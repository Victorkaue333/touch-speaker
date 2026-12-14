// Live caption on the pill (spec legenda-ao-vivo, ADR-14): while the person speaks, main sends Groq the audio
// recorded so far and the pill shows the text that came back — a preview only. The final transcription, its
// filters, the Refiner and the paste do not change, and never wait for a preview (FR-DICT-48).
// Pure: no `electron`; clock and Transcriber injected. One instance for the whole app, because the budget and the
// 429 cooldown outlive a dictation; begin/end per dictation. SessionController stays the owner of the session: this
// only says what to show, through the callback given to `begin`. Nothing here is ever written to disk or log
// except counts, times and codes (FR-DICT-50…52).
import type { RecorderChunkPayload } from '../shared/ipc';
import type { ErrorCode } from './errors';
import type { LogPort } from './logger';
import type { Transcriber, TranscriptionResult } from './transcribe/transcriber';

/** The constants of the spec (D13, approved by Victor on 13/dez/2026). Documented in docs/API.md. */
export const LIVE_CAPTION = {
  /** The timeslice of the recorder (pill.ts, `recorder.start(1000)`): each piece is ~1 s of audio. */
  chunkMs: 1000,
  /** FR-DICT-37 (D2): the first preview with 3 s of audio, then every 3 s. */
  intervalMs: 3000,
  /** FR-DICT-39 (D3): no preview from 30 s of audio on. */
  maxAudioMs: 30_000,
  /** FR-DICT-40. */
  timeoutMs: 4000,
  /** FR-DICT-49: in the whole app, half of the 20 req/min and of the audio per hour and per day of Groq. */
  perMinute: 10,
  perHourSeconds: 3600,
  perDaySeconds: 14_400,
  /** Groq bills at least 10 s per request; the budget counts it the same way. */
  minBilledSeconds: 10,
  /** FR-DICT-46 (D6): suspension after a 429 without `retry-after`. */
  cooldownMs: 60_000,
  /** FR-DICT-44: two failed previews in a row stop the previews of the dictation. */
  maxFailures: 2,
  /** FR-DICT-53: one recorder piece, and the whole dictation (the limit of the final, index.ts MAX_AUDIO_BYTES). */
  maxChunkBytes: 256 * 1024,
  maxSessionBytes: 25 * 1024 * 1024,
  /** FR-DICT-54: what fits in two lines of the pill. */
  captionChars: 110,
  /** D7: always the turbo, whatever the final uses (Groq limits are per model). */
  model: 'whisper-large-v3-turbo',
} as const;

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** How a preview ended, for `live_caption_partial.outcome` (FR-DICT-50). Never text. */
export type LiveCaptionOutcome = 'shown' | 'empty' | 'stale' | 'aborted' | ErrorCode;

/**
 * Why the previews stopped in a dictation (FR-DICT-51). `refused`: Groq answered 400 to a preview, which means it
 * does not take the truncated recording — the previews stay off until the app restarts (T1 fallback).
 */
export type LiveCaptionOffReason = 'limit_30s' | 'rate_limited' | 'failures' | 'budget' | 'chunk_gap' | 'refused';

export interface LiveCaptionView {
  caption: string;
  /** The previews stopped at 30 s: the caption stays, dimmed (FR-DICT-39). */
  frozen: boolean;
  /** Where the words this preview added start in `caption` (= its length when none; revision of 14/dez/2026). */
  freshAt: number;
}

/** What main does with a recorder:chunk: `rejected` is logged as ipc_rejected; `ignored` is dropped quietly. */
export type ChunkVerdict = 'accepted' | 'ignored' | 'rejected';

/**
 * The last ~110 characters of a preview, cut at a word, with "…" at the start when something was left out
 * (FR-DICT-54). Whitespace is collapsed: the pill shows one running text.
 */
export function captionTail(text: string, max: number = LIVE_CAPTION.captionChars): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const start = clean.length - (max - 1);
  let tail = clean.slice(start);
  // Starts mid-word: drop that piece, unless the only word is longer than the room.
  if (clean[start - 1] !== ' ') {
    const space = tail.indexOf(' ');
    if (space >= 0 && space < tail.length - 1) tail = tail.slice(space + 1);
  }
  return `…${tail.trimStart()}`;
}

/**
 * Where the words that `next` added to `previous` start in `caption`, the tail of `next` (revision of 14/dez/2026):
 * the words after the run both previews share, compared without case or punctuation, since Whisper may redo them.
 * Returns `caption.length` when nothing is new, 0 when every word of the caption is.
 */
// shortcut: a common prefix only, so Whisper rewriting an early word marks everything after it as new; upgrade to a
// word alignment (LCS) if that shows up often on V-LV.
export function freshStart(previous: string, next: string, caption: string): number {
  const key = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const before = previous.split(/\s+/).filter(Boolean).map(key);
  const after = next.split(/\s+/).filter(Boolean).map(key);
  let same = 0;
  while (same < before.length && same < after.length && before[same] === after[same]) same += 1;
  const fresh = after.length - same;
  if (fresh <= 0) return caption.length;
  const starts = [...caption.matchAll(/\S+/g)].map((m) => m.index);
  return fresh >= starts.length ? 0 : (starts[starts.length - fresh] ?? 0);
}

/**
 * Shape check of recorder:chunk (FR-DICT-53; renderer input is untrusted): string `sessionId`, integer `seq` ≥ 0,
 * an `audio/` mime type, 1 byte to 256 KB of data. Order and session are checked by the controller.
 */
export function asRecorderChunk(p: unknown): RecorderChunkPayload | null {
  if (typeof p !== 'object' || p === null) return null;
  const r = p as Record<string, unknown>;
  if (typeof r.sessionId !== 'string' || r.sessionId.length > 64) return null;
  if (typeof r.mimeType !== 'string' || !r.mimeType.startsWith('audio/') || r.mimeType.length > 64) return null;
  if (typeof r.seq !== 'number' || !Number.isInteger(r.seq) || r.seq < 0) return null;
  let data: ArrayBuffer | null = null;
  if (r.data instanceof ArrayBuffer) data = r.data;
  else if (ArrayBuffer.isView(r.data)) data = new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength).slice().buffer;
  if (!data || data.byteLength === 0 || data.byteLength > LIVE_CAPTION.maxChunkBytes) return null;
  return { sessionId: r.sessionId, seq: r.seq, mimeType: r.mimeType, data };
}

interface Dictation {
  sessionId: string;
  short: string;
  chunks: Uint8Array[];
  bytes: number;
  mimeType: string;
  nextSeq: number;
  /** Audio (ms) of the last preview asked for: the cadence follows the audio, not a timer. */
  lastRequestAudioMs: number;
  inFlight: AbortController | null;
  lastShownSeq: number;
  /** The whole text of the last preview shown, to tell its words from the next one's (memory only, never logged). */
  text: string;
  caption: string;
  frozen: boolean;
  failures: number;
  off: boolean;
  budgetLogged: boolean;
  onCaption: (view: LiveCaptionView) => void;
}

export interface LiveCaptionDeps {
  transcriber: Transcriber;
  language: string;
  log: LogPort;
  now?: () => number;
}

export class LiveCaptionController {
  private dictation: Dictation | null = null;
  /** Previews sent in the last 24 h (when, billed seconds): memory only, zero at every start (RISK-054). */
  private sent: { at: number; seconds: number }[] = [];
  private cooldownUntil = 0;
  private refused = false;
  private readonly now: () => number;

  constructor(private readonly deps: LiveCaptionDeps) {
    this.now = deps.now ?? Date.now;
  }

  /** Whether the pill should forward its pieces at all (false after Groq refused a preview). */
  enabled(): boolean {
    return !this.refused;
  }

  /** A dictation starts. Any previous one is ended first. */
  begin(sessionId: string, onCaption: (view: LiveCaptionView) => void): void {
    this.end();
    this.dictation = {
      sessionId,
      short: sessionId.slice(0, 8),
      chunks: [],
      bytes: 0,
      mimeType: 'audio/webm',
      nextSeq: 0,
      lastRequestAudioMs: Number.NEGATIVE_INFINITY,
      inFlight: null,
      lastShownSeq: -1,
      text: '',
      caption: '',
      frozen: false,
      failures: 0,
      off: this.refused,
      budgetLogged: false,
      onCaption,
    };
  }

  /**
   * The recording ended (released, time limit, Esc, error, quit): aborts the preview in flight, drops the audio,
   * and any late answer is thrown away (FR-DICT-43, FR-DICT-52). Idempotent.
   */
  end(): void {
    const d = this.dictation;
    if (!d) return;
    this.dictation = null;
    d.inFlight?.abort();
    d.inFlight = null;
    d.chunks = [];
    d.bytes = 0;
  }

  /** One recorder:chunk of the dictation being recorded, already shape-checked (asRecorderChunk). */
  chunk(p: RecorderChunkPayload): ChunkVerdict {
    const d = this.dictation;
    if (!d || p.sessionId !== d.sessionId) return 'rejected';
    // Previews over: the audio is no longer kept, and later pieces are dropped quietly.
    if (d.off) return 'ignored';
    if (p.seq !== d.nextSeq || d.bytes + p.data.byteLength > LIVE_CAPTION.maxSessionBytes) {
      this.stopPreviews(d, 'chunk_gap');
      return 'rejected';
    }
    if (d.nextSeq === 0) d.mimeType = p.mimeType;
    d.chunks.push(new Uint8Array(p.data));
    d.bytes += p.data.byteLength;
    d.nextSeq += 1;
    this.maybeRequest(d);
    return 'accepted';
  }

  /** The final got a 429: previews of every dictation wait for `retry-after`, or 60 s (FR-DICT-46). */
  rateLimited(session: string, retryAfterMs?: number): void {
    const cooldown = this.suspend(retryAfterMs);
    this.deps.log.info('live_caption_off', { session, reason: 'rate_limited', cooldown_ms: cooldown });
  }

  // ---- Inside ----------------------------------------------------------------------------------------

  private maybeRequest(d: Dictation): void {
    const audioMs = d.nextSeq * LIVE_CAPTION.chunkMs;
    if (audioMs >= LIVE_CAPTION.maxAudioMs) {
      this.stopPreviews(d, 'limit_30s');
      d.frozen = true;
      if (d.caption) d.onCaption({ caption: d.caption, frozen: true, freshAt: d.caption.length });
      return;
    }
    if (audioMs < LIVE_CAPTION.intervalMs || audioMs - d.lastRequestAudioMs < LIVE_CAPTION.intervalMs) return;
    if (d.inFlight) return; // one in flight (FR-DICT-38): this one is skipped
    const now = this.now();
    if (now < this.cooldownUntil) return;
    const seconds = Math.max(LIVE_CAPTION.minBilledSeconds, audioMs / 1000);
    if (!this.fitsBudget(now, seconds)) {
      // D14: skip, do not stretch. Logged once per dictation.
      if (!d.budgetLogged) this.deps.log.info('live_caption_off', { session: d.short, reason: 'budget' });
      d.budgetLogged = true;
      return;
    }
    // Counted when sent, aborted or failed included: Groq counts the request (FR-DICT-49).
    this.sent.push({ at: now, seconds });
    d.lastRequestAudioMs = audioMs;
    void this.request(d, d.nextSeq - 1, audioMs, now);
  }

  private async request(d: Dictation, seq: number, audioMs: number, startedAt: number): Promise<void> {
    const abort = new AbortController();
    d.inFlight = abort;
    const audio = new Uint8Array(d.bytes);
    let offset = 0;
    for (const piece of d.chunks) {
      audio.set(piece, offset);
      offset += piece.byteLength;
    }
    let result: TranscriptionResult;
    try {
      result = await this.deps.transcriber.transcribe(audio.buffer, d.mimeType, {
        language: this.deps.language,
        signal: abort.signal,
        timeoutMs: LIVE_CAPTION.timeoutMs,
        retry: false,
        model: LIVE_CAPTION.model,
      });
    } catch {
      result = { kind: 'error', code: 'provider_error' };
    }
    if (d.inFlight === abort) d.inFlight = null;
    const outcome = this.settle(d, seq, result, abort.signal.aborted);
    this.deps.log.info('live_caption_partial', {
      session: d.short,
      seq,
      audio_ms: audioMs,
      latency_ms: this.now() - startedAt,
      outcome,
    });
  }

  private settle(d: Dictation, seq: number, result: TranscriptionResult, aborted: boolean): LiveCaptionOutcome {
    // An abort comes back as network_error: it is ours, not a failure (FR-DICT-43).
    if (aborted || this.dictation !== d) return 'aborted';
    if (result.kind === 'error') {
      if (result.code === 'rate_limited') {
        const cooldown = this.suspend(result.retryAfterMs);
        this.stopPreviews(d, 'rate_limited', { cooldown_ms: cooldown });
      } else if (result.status === 400) {
        this.refused = true;
        this.stopPreviews(d, 'refused');
      } else {
        d.failures += 1;
        if (d.failures >= LIVE_CAPTION.maxFailures) this.stopPreviews(d, 'failures');
      }
      return result.code;
    }
    d.failures = 0;
    if (result.kind === 'no_speech') return 'empty'; // the caption before stays (FR-DICT-42)
    if (seq <= d.lastShownSeq) return 'stale';
    d.lastShownSeq = seq;
    d.caption = captionTail(result.text);
    const freshAt = freshStart(d.text, result.text, d.caption);
    d.text = result.text;
    d.onCaption({ caption: d.caption, frozen: d.frozen, freshAt });
    return 'shown';
  }

  private stopPreviews(d: Dictation, reason: LiveCaptionOffReason, extra: Record<string, number> = {}): void {
    if (d.off) return;
    d.off = true;
    d.chunks = [];
    d.bytes = 0;
    this.deps.log.info('live_caption_off', { session: d.short, reason, ...extra });
  }

  /** Starts (or extends) the app-wide cooldown; returns its length in ms. */
  private suspend(retryAfterMs: number | undefined): number {
    const cooldown = retryAfterMs ?? LIVE_CAPTION.cooldownMs;
    this.cooldownUntil = Math.max(this.cooldownUntil, this.now() + cooldown);
    return cooldown;
  }

  private fitsBudget(now: number, seconds: number): boolean {
    this.sent = this.sent.filter((s) => now - s.at < DAY_MS);
    let minute = 0;
    let hour = 0;
    let day = 0;
    for (const s of this.sent) {
      day += s.seconds;
      if (now - s.at < HOUR_MS) hour += s.seconds;
      if (now - s.at < MINUTE_MS) minute += 1;
    }
    return (
      minute + 1 <= LIVE_CAPTION.perMinute &&
      hour + seconds <= LIVE_CAPTION.perHourSeconds &&
      day + seconds <= LIVE_CAPTION.perDaySeconds
    );
  }
}
