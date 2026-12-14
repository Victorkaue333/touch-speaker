// Single owner of the dictation session state (spec ditado-por-voz §6):
// idle → recording → transcribing → inserting → idle, with error/notice messages on the pill.
import { randomUUID } from 'node:crypto';
import { DEFAULT_APPEARANCE, type PillAppearance, pillAppearanceOf } from '../shared/appearance';
import {
  Channel,
  type HistoryEntryStatus,
  type PillState,
  type RecorderAutoStop,
  type RecorderChunkPayload,
  type RecorderErrorPayload,
  type RecorderResultPayload,
  type RecorderStartedPayload,
  type SessionMode,
} from '../shared/ipc';
import type { AppConfig } from './config';
import { isPromptEcho } from './dictionary/prompt';
import type { DictionaryPort, DictionarySnapshot } from './dictionary/service';
import type { ErrorCode } from './errors';
import type { HistoryPort } from './history/service';
import type { HotkeyHost, SessionPhase } from './hotkey';
import type { InsertOutcome } from './insert/inserter';
import type { ChunkVerdict, LiveCaptionController } from './live-caption';
import type { LogPort } from './logger';
import type { Refiner } from './refine';
import { errorMessage, strings } from './strings';
import { MIN_AUDIO_MS } from './transcribe/filters';
import type { Transcriber } from './transcribe/transcriber';

export interface PillPort {
  setState(state: PillState): void;
  send(channel: string, payload: unknown): void;
}

export interface InserterPort {
  insert(text: string): Promise<InsertOutcome>;
}

export interface SessionDeps {
  config: AppConfig;
  transcriber: Transcriber;
  refiner: Refiner;
  inserter: InserterPort;
  pill: PillPort;
  log: LogPort;
  now?: () => number;
  onRecordingChange?: (recording: boolean) => void;
  /**
   * Spec historico (FR-HIST-01…04, 17): gets the text of a dictation once its insertion ended, after
   * dictation_done (or session_exception) is logged, so the paste and total_ms never wait for the database.
   * Never throws. Absent → nothing changes.
   */
  history?: HistoryPort;
  /**
   * Spec aparencia-personalizavel FR-UI-65: the background and effective meter colour of the pill, read at each
   * pill:state. Absent → Grafite and Teal, the pill as before.
   */
  pillAppearance?: () => PillAppearance;
  /**
   * Spec pontuacao-por-voz FR-DICT-14, 27, 28 (D10, option B): spoken punctuation commands, applied to the
   * transcribed text before the Refiner. Pure and synchronous. Absent (option off, or language other than `pt`)
   * → the text goes to the Refiner as it came and `commands` is 0. If it throws, the original text goes on.
   */
  textCommands?: (text: string) => { text: string; commands: number };
  /**
   * Spec legenda-ao-vivo (ADR-14): previews of the transcription on the pill while recording. One instance for the
   * app (budget and cooldown outlive a dictation). Absent (option off, read at startup — D15) → today's behaviour:
   * no recorder:chunk, one request per dictation (FR-DICT-36).
   */
  liveCaption?: LiveCaptionController;
  /**
   * Spec dicionario-pessoal (D4, D13): the personal dictionary, from the in-memory cache of main. Its snapshot is read
   * once per dictation, before the transcription: the `prompt` to Groq and the replacements after the punctuation
   * commands, before the Refiner. Absent, or `current()` null (no database) → today: no `prompt`, no replacement.
   */
  dictionary?: DictionaryPort;
}

type State = 'idle' | 'recording' | 'transcribing' | 'inserting';

/** How long the recorder may take to hand over the audio after `stop`. */
const RESULT_TIMEOUT_MS = 5000;
/** "Cancelado" after Esc or the cancel shortcut: long enough to read, short enough not to get in the way. */
const CANCEL_VISIBLE_MS = 600;
/** "Colado ✓" after a paste (revision of 14/dez/2026): a glance, then the pill goes. A new press starts at once. */
const PASTED_VISIBLE_MS = 1200;
const QUOTE_CHARS = 60;
const WARN_BEFORE_END_MS = 30_000;

const shortId = (id: string) => id.slice(0, 8);

/**
 * The quote of the pasted text on "Colado ✓": one line, at most `max` characters (code points), "…" when cut.
 * Only for the pill — the text never goes to the log.
 */
export function pastedExcerpt(text: string, max = QUOTE_CHARS): string {
  const chars = Array.from(text.replace(/\s+/g, ' ').trim());
  if (chars.length <= max) return chars.join('');
  return `${chars.slice(0, max - 1).join('').trimEnd()}…`;
}

/** How long an error or notice stays on the pill: 4 s plus 40 ms per character, at most 10 s. */
export function messageVisibleMs(message: string): number {
  return Math.min(10_000, 4000 + 40 * message.length);
}

/** The small badge above the main text (revision of 14/dez/2026); "Cancelado" and hidden have none. */
function badgeOf(partial: Pick<PillState, 'state' | 'tone'>): string | undefined {
  switch (partial.state) {
    case 'listening':
      return strings.badgeListening;
    case 'transcribing':
      return strings.badgeTranscribing;
    case 'error':
      return strings.badgeError;
    case 'notice':
      if (partial.tone === 'cancelled') return undefined;
      if (partial.tone === 'silence') return strings.badgeSilence;
      return partial.tone === 'done' ? strings.badgeDone : strings.badgeNotice;
    default:
      return undefined;
  }
}

export class SessionController implements HotkeyHost {
  private state: State = 'idle';
  private sessionId = '';
  private mode: SessionMode = 'hold';
  private inserting = false;
  private nearLimit = false;
  /** The live caption shown now (FR-DICT-41); kept into "Transcrevendo…" (D8), dropped on any message. */
  private caption = '';
  private captionFrozen = false;
  private captionFreshAt = 0;
  private startedAt = 0;
  private releasedAt = 0;
  private sessionTimers: NodeJS.Timeout[] = [];
  private resultTimer: NodeJS.Timeout | null = null;
  private messageTimer: NodeJS.Timeout | null = null;
  private readonly now: () => number;

  constructor(private readonly deps: SessionDeps) {
    this.now = deps.now ?? Date.now;
  }

  // ---- HotkeyHost -------------------------------------------------------------------------------

  phase(): SessionPhase {
    if (this.state === 'idle') return 'idle';
    return this.state === 'recording' ? 'recording' : 'busy';
  }

  isInserting(): boolean {
    return this.inserting;
  }

  setInserting(value: boolean): void {
    this.inserting = value;
  }

  start(): void {
    if (this.state !== 'idle') return;
    this.clearMessageTimer();
    if (!this.deps.transcriber.hasCredentials()) {
      this.deps.log.warn('session_rejected', { code: 'no_api_key' });
      this.showMessage('error', errorMessage('no_api_key'));
      return;
    }

    const { config } = this.deps;
    this.sessionId = randomUUID();
    this.state = 'recording';
    this.mode = 'hold';
    this.nearLimit = false;
    this.caption = '';
    this.captionFrozen = false;
    this.startedAt = this.now();
    this.deps.onRecordingChange?.(true);
    const live = this.deps.liveCaption;
    live?.begin(this.sessionId, (view) => {
      // Only while recording: an answer that arrives later never changes the pill (FR-DICT-43).
      if (this.state !== 'recording') return;
      this.caption = view.caption;
      this.captionFrozen = view.frozen;
      this.captionFreshAt = view.freshAt;
      this.showListening();
    });
    this.showListening();
    this.deps.pill.send(Channel.RecorderStart, {
      sessionId: this.sessionId,
      deviceId: config.microphoneDeviceId,
      maxMs: config.maxRecordingMs,
      sounds: config.sounds,
      liveCaption: live?.enabled() ?? false,
    });

    const max = config.maxRecordingMs;
    this.sessionTimers.push(
      setTimeout(() => {
        this.nearLimit = true;
        this.showListening();
      }, Math.max(0, max - WARN_BEFORE_END_MS)),
      setTimeout(() => {
        this.deps.log.info('session_timeout', { session: shortId(this.sessionId) });
        this.stop();
      }, max),
    );
    this.deps.log.info('session_start', { session: shortId(this.sessionId) });
  }

  switchToHandsFree(): void {
    if (this.state !== 'recording') return;
    this.mode = 'handsfree';
    this.showListening();
  }

  stop(): void {
    if (this.state !== 'recording') return;
    this.clearSessionTimers();
    this.deps.liveCaption?.end();
    this.state = 'transcribing';
    this.releasedAt = this.now();
    this.deps.onRecordingChange?.(false);
    this.deps.pill.send(Channel.RecorderStop, { sessionId: this.sessionId });
    this.setPill({ state: 'transcribing', message: strings.transcribing });
    this.resultTimer = setTimeout(() => this.fail('recorder_failed'), RESULT_TIMEOUT_MS);
    this.deps.log.info('session_stop', {
      session: shortId(this.sessionId),
      mode: this.mode,
      recorded_ms: this.releasedAt - this.startedAt,
    });
  }

  cancel(reason: 'escape' | 'shortcut'): void {
    if (this.state !== 'recording') return;
    this.abortRecording(reason);
    this.showMessage('notice', strings.cancelled, CANCEL_VISIBLE_MS, { tone: 'cancelled' });
  }

  // ---- Recorder events (from the pill renderer, already validated by main) -----------------------

  /**
   * A piece of the recording, for the live caption (FR-DICT-35, FR-DICT-53). Another session, or no live caption
   * → rejected (main logs ipc_rejected). The current session no longer recording (the piece the recorder flushes
   * on stop) → ignored quietly.
   */
  onRecorderChunk(payload: RecorderChunkPayload): ChunkVerdict {
    const live = this.deps.liveCaption;
    if (!live || payload.sessionId !== this.sessionId) return 'rejected';
    if (this.state !== 'recording') return 'ignored';
    return live.chunk(payload);
  }

  onRecorderStarted(payload: RecorderStartedPayload): void {
    if (payload.sessionId !== this.sessionId) return;
    this.deps.log.info('recorder_started', { session: shortId(this.sessionId), latency_ms: this.now() - this.startedAt });
  }

  onRecorderError(payload: RecorderErrorPayload): void {
    if (payload.sessionId !== this.sessionId) return;
    if (this.state !== 'recording' && this.state !== 'transcribing') return;
    this.clearSessionTimers();
    if (this.state === 'recording') this.deps.onRecordingChange?.(false);
    this.fail(payload.code);
  }

  async onRecorderResult(payload: RecorderResultPayload): Promise<void> {
    if (payload.sessionId !== this.sessionId) return;
    if (payload.autoStop) this.onAutoStop(payload.autoStop);
    if (this.state !== 'transcribing') return;
    this.clearResultTimer();
    const session = shortId(this.sessionId);

    if (payload.durationMs < MIN_AUDIO_MS) {
      this.finishEmpty(session);
      return;
    }

    const sessionId = this.sessionId;
    const audioMs = Math.round(payload.durationMs);
    // Set once the text exists (after the Refiner): an exception before it records nothing (FR-HIST-02).
    let text = '';
    let recorded = false;
    // One snapshot for the whole dictation, taken before the first await (FR-VOCAB-13).
    const dictionary = this.deps.dictionary?.current() ?? null;
    try {
      const uploadStarted = this.now();
      const options = { language: this.deps.config.language, speechEndMs: payload.speechEndMs };
      let prompt = dictionary?.prompt ? { prompt: dictionary.prompt, terms: dictionary.promptTerms } : null;
      let result = await this.deps.transcriber.transcribe(payload.audio, payload.mimeType, {
        ...options,
        ...(prompt ? { prompt: prompt.prompt } : {}),
      });
      // FR-VOCAB-24: a 400 to a request with `prompt` is redone once without it; only a redo that works turns the
      // prompt off (until restart). A redo that fails goes down the error path of today.
      if (prompt && result.kind === 'error' && result.status === 400) {
        prompt = null;
        result = await this.deps.transcriber.transcribe(payload.audio, payload.mimeType, options);
        if (result.kind !== 'error') {
          this.deps.dictionary?.refusePrompt();
          this.deps.log.warn('dictionary_prompt_refused', { session });
        }
      }
      const transcribeMs = this.now() - uploadStarted;

      if (result.kind === 'error') {
        this.deps.log.warn('transcribe_failed', { session, code: result.code, transcribe_ms: transcribeMs });
        // FR-DICT-46: a limit hit by the final suspends the previews too.
        if (result.code === 'rate_limited') this.deps.liveCaption?.rateLimited(session, result.retryAfterMs);
        this.fail(result.code);
        return;
      }
      if (result.kind === 'no_speech') {
        this.finishEmpty(session);
        return;
      }

      // FR-VOCAB-25: the whole prompt back as the text, from a request that carried it, is no speech.
      if (prompt && isPromptEcho(result.text, prompt)) {
        this.finishEmpty(session);
        return;
      }

      const commanded = this.applyTextCommands(session, result.text);
      const corrected = this.applyDictionary(session, dictionary, commanded.text);
      const refined = await this.deps.refiner.refine(corrected.text);
      if (!refined) {
        this.finishEmpty(session);
        return;
      }
      text = refined;

      this.state = 'inserting';
      const outcome = await this.deps.inserter.insert(text);
      this.state = 'idle';
      this.deps.log.info('dictation_done', {
        session,
        mode: this.mode,
        audio_ms: audioMs,
        audio_bytes: payload.audio.byteLength,
        transcribe_ms: transcribeMs,
        total_ms: this.now() - this.releasedAt,
        chars: text.length,
        commands: commanded.commands,
        dictionary: corrected.replaced,
        prompt_terms: prompt?.terms ?? 0,
        outcome,
      });
      recorded = true;
      this.record(sessionId, text, audioMs, outcome);
      if (outcome === 'copied') this.showMessage('notice', errorMessage('paste_blocked'));
      else
        this.showMessage('notice', strings.pasted, PASTED_VISIBLE_MS, {
          tone: 'done',
          quote: strings.pastedQuote(pastedExcerpt(text)),
        });
    } catch (err) {
      this.deps.log.error('session_exception', { session, name: err instanceof Error ? err.name : 'unknown' });
      this.fail('provider_error');
      // The insertion threw after the text existed: keep it, so it can be copied again (FR-HIST-02).
      if (text && !recorded) this.record(sessionId, text, audioMs, 'failed');
    }
  }

  /**
   * The spoken punctuation step (FR-DICT-14, 27). Its own try: a throw here must not become provider_error and
   * lose the dictation — the text goes on as Whisper returned it, and only the error name is logged.
   */
  private applyTextCommands(session: string, text: string): { text: string; commands: number } {
    const step = this.deps.textCommands;
    if (!step) return { text, commands: 0 };
    try {
      return step(text);
    } catch (err) {
      this.deps.log.warn('voice_commands_failed', { session, name: err instanceof Error ? err.name : 'unknown' });
      return { text, commands: 0 };
    }
  }

  /**
   * The personal dictionary step (FR-VOCAB-14, 19), after the punctuation commands. Its own try: a throw goes on with
   * the text that came in, logging only the error name — never the text nor a term (FR-VOCAB-27).
   */
  private applyDictionary(session: string, dictionary: DictionarySnapshot | null, text: string): { text: string; replaced: number } {
    if (!dictionary) return { text, replaced: 0 };
    try {
      return dictionary.apply(text);
    } catch (err) {
      this.deps.log.warn('dictionary_failed', { session, name: err instanceof Error ? err.name : 'unknown' });
      return { text, replaced: 0 };
    }
  }

  /** The pill ended a hands-free recording by itself (spec ditado-por-voz §4.7, revision of 13/dez/2026). */
  private onAutoStop(reason: RecorderAutoStop): void {
    if (reason === 'silence') {
      if (this.state !== 'recording') return; // a tap on the key got there first
      this.deps.log.info('session_auto_stop', { session: shortId(this.sessionId), reason });
      this.stop();
      return;
    }
    if (this.state !== 'recording' && this.state !== 'transcribing') return;
    this.deps.log.info('session_auto_stop', { session: shortId(this.sessionId), reason });
    if (this.state === 'recording') {
      this.clearSessionTimers();
      this.deps.onRecordingChange?.(false);
    }
    this.clearResultTimer();
    this.deps.liveCaption?.end();
    this.state = 'idle';
    this.showMessage('notice', strings.nothingHeard, CANCEL_VISIBLE_MS, { tone: 'silence' });
  }

  /** Hands the dictation to the history, after the log line that closes it (FR-HIST-04). Never throws. */
  private record(id: string, text: string, audioMs: number, status: HistoryEntryStatus): void {
    const history = this.deps.history;
    if (!history) return;
    try {
      history.save({ id, createdAt: new Date(this.now()).toISOString(), text, audioMs, status });
    } catch {
      // HistoryPort.save does not throw; this is only a second guard for the dictation (FR-HIST-17).
    }
  }

  /** Cancels whatever is running; used when the app quits. */
  shutdown(): void {
    // Quitting: no "Cancelado", the pill just goes away.
    if (this.state === 'recording') {
      this.abortRecording('escape');
      this.hidePill();
    }
    this.clearSessionTimers();
    this.clearResultTimer();
    this.clearMessageTimer();
    this.deps.liveCaption?.end();
  }

  // ---- Helpers ----------------------------------------------------------------------------------

  private abortRecording(reason: 'escape' | 'shortcut'): void {
    this.clearSessionTimers();
    this.deps.liveCaption?.end();
    this.deps.pill.send(Channel.RecorderCancel, { sessionId: this.sessionId });
    this.state = 'idle';
    this.deps.onRecordingChange?.(false);
    this.deps.log.info('session_cancel', { session: shortId(this.sessionId), reason });
  }

  private finishEmpty(session: string): void {
    this.state = 'idle';
    this.hidePill();
    this.deps.log.info('session_empty', { session, code: 'no_speech' });
  }

  private fail(code: ErrorCode): void {
    this.clearResultTimer();
    this.deps.liveCaption?.end();
    this.state = 'idle';
    this.deps.log.warn('session_error', { session: shortId(this.sessionId), code });
    this.showMessage('error', errorMessage(code));
  }

  private showListening(): void {
    const hint = this.nearLimit
      ? strings.endsIn(WARN_BEFORE_END_MS / 1000)
      : this.mode === 'handsfree'
        ? strings.handsFreeHint
        : undefined;
    this.setPill({ state: 'listening', message: strings.listening, hint, warn: this.nearLimit, escHint: strings.escHint });
  }

  private showMessage(
    kind: 'error' | 'notice',
    message: string,
    visibleMs = messageVisibleMs(message),
    extra: Pick<PillState, 'tone' | 'quote'> = {},
  ): void {
    this.setPill({ state: kind, message, ...extra });
    this.clearMessageTimer();
    this.messageTimer = setTimeout(() => {
      this.messageTimer = null;
      if (this.state === 'idle') this.hidePill();
    }, visibleMs);
  }

  private hidePill(): void {
    this.setPill({ state: 'hidden' });
  }

  private setPill(partial: Omit<PillState, 'mode' | 'sounds' | 'pillAppearance' | 'badge'>): void {
    const pillAppearance = this.deps.pillAppearance?.() ?? pillAppearanceOf(DEFAULT_APPEARANCE);
    const state: PillState = { ...partial, mode: this.mode, sounds: this.deps.config.sounds, pillAppearance };
    const badge = badgeOf(partial);
    if (badge) state.badge = badge;
    if (this.deps.liveCaption) {
      // The window is taller with the option on: the pill sticks to the edge of the screen (FR-DICT-54).
      state.anchor = this.deps.config.pill.position === 'top-center' ? 'top' : 'bottom';
      // Only listening and transcribing carry the caption; errors, notices and hidden drop it (FR-DICT-56).
      if (this.caption && (partial.state === 'listening' || partial.state === 'transcribing')) {
        state.caption = this.caption;
        if (this.captionFrozen) state.captionFrozen = true;
        else if (this.captionFreshAt < this.caption.length) state.captionFreshAt = this.captionFreshAt;
      }
    }
    this.deps.pill.setState(state);
  }

  private clearSessionTimers(): void {
    for (const t of this.sessionTimers) clearTimeout(t);
    this.sessionTimers = [];
  }

  private clearResultTimer(): void {
    if (this.resultTimer) clearTimeout(this.resultTimer);
    this.resultTimer = null;
  }

  private clearMessageTimer(): void {
    if (this.messageTimer) clearTimeout(this.messageTimer);
    this.messageTimer = null;
  }
}
