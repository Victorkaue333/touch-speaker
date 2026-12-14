import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import type { HistoryEntryInput } from '../main/history/service';
import { LIVE_CAPTION, LiveCaptionController } from '../main/live-caption';
import { SessionController } from '../main/session';
import { strings } from '../main/strings';
import type { TranscribeOptions, TranscriptionResult } from '../main/transcribe/transcriber';
import { Channel, type PillState, type RecorderStartPayload } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// TEST-033 — spec legenda-ao-vivo (FR-DICT-34, 36, 41, 43, 47, 48, 56; crit. 1, 2, 8, 11, 12, 14, 18, 20): the
// SessionController with the live caption. Previews are told apart from the final by their options (turbo model,
// no retry). The words are distinctive so the log check (C1) cannot pass by accident.

const FINAL = 'Zebracapivara final do ditado.';
const PREVIEW = 'Zebracapivara prévia';

interface Rig {
  session: SessionController;
  log: RecordingLog;
  pillStates: PillState[];
  inserted: string[];
  saved: HistoryEntryInput[];
  finals: TranscribeOptions[];
  previews: { opts: TranscribeOptions; resolve: (r: TranscriptionResult) => void }[];
  started: () => RecorderStartPayload | null;
  speak: (n: number) => string[];
  release: (durationMs?: number) => Promise<void>;
}

let rigs: Rig[] = [];
afterEach(() => {
  for (const r of rigs) r.session.shutdown();
  rigs = [];
});

function rig(options: { live?: boolean; final?: TranscriptionResult; position?: 'bottom-center' | 'top-center' } = {}): Rig {
  const pillStates: PillState[] = [];
  const inserted: string[] = [];
  const saved: HistoryEntryInput[] = [];
  const finals: TranscribeOptions[] = [];
  const previews: Rig['previews'] = [];
  const log = new RecordingLog();
  let started: RecorderStartPayload | null = null;
  const transcriber = {
    hasCredentials: () => true,
    transcribe: (_audio: ArrayBuffer, _mime: string, opts: TranscribeOptions): Promise<TranscriptionResult> => {
      if (opts.retry === false && opts.model === LIVE_CAPTION.model) {
        return new Promise((resolve) => {
          previews.push({ opts, resolve });
          opts.signal?.addEventListener('abort', () => resolve({ kind: 'error', code: 'network_error' }));
        });
      }
      finals.push(opts);
      return Promise.resolve(options.final ?? { kind: 'text', text: FINAL, audioSeconds: 4 });
    },
  };
  const config = structuredClone(DEFAULT_CONFIG);
  if (options.position) config.pill.position = options.position;
  const session = new SessionController({
    config,
    transcriber,
    refiner: { refine: async (text: string) => text },
    inserter: {
      insert: async (text: string) => {
        inserted.push(text);
        return 'inserted';
      },
    },
    pill: {
      setState: (s) => pillStates.push(s),
      send: (channel, payload) => {
        if (channel === Channel.RecorderStart) started = payload as RecorderStartPayload;
      },
    },
    log,
    history: { save: (entry) => saved.push(entry) },
    ...(options.live === false ? {} : { liveCaption: new LiveCaptionController({ transcriber, language: 'pt', log }) }),
  });
  let seq = 0;
  const r: Rig = {
    session,
    log,
    pillStates,
    inserted,
    saved,
    finals,
    previews,
    started: () => started,
    speak: (n) => {
      const verdicts: string[] = [];
      for (let i = 0; i < n; i++) {
        verdicts.push(
          session.onRecorderChunk({ sessionId: started?.sessionId ?? '', seq: seq++, mimeType: 'audio/webm', data: new ArrayBuffer(8) }),
        );
      }
      return verdicts;
    },
    release: async (durationMs = 6000) => {
      session.stop();
      await session.onRecorderResult({ sessionId: started?.sessionId ?? '', audio: new ArrayBuffer(64), mimeType: 'audio/webm', durationMs });
    },
  };
  seq = 0;
  rigs.push(r);
  return r;
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('SessionController with the live caption (TEST-033)', () => {
  it('recorder:start says whether the pill forwards its pieces (criteria 1, 2)', () => {
    const on = rig();
    on.session.start();
    assert.equal(on.started()?.liveCaption, true);
    assert.deepEqual(on.speak(2), ['accepted', 'accepted']);

    const off = rig({ live: false });
    off.session.start();
    assert.equal(off.started()?.liveCaption, false);
    assert.deepEqual(off.speak(1), ['rejected'], 'no live caption: a piece is refused (ipc_rejected)');
    assert.equal(off.pillStates.some((s) => 'anchor' in s || 'caption' in s), false, 'the pill state of today');
  });

  it('a preview becomes the caption of "Ouvindo…", anchored to the edge of the window', async () => {
    const r = rig({ position: 'top-center' });
    r.session.start();
    r.speak(3);
    assert.equal(r.previews.length, 1);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    const last = r.pillStates.at(-1);
    assert.equal(last?.state, 'listening');
    assert.equal(last?.message, strings.listening);
    assert.equal(last?.caption, PREVIEW);
    assert.equal(last?.anchor, 'top');
    assert.equal(r.pillStates[0]?.anchor, 'top');
    assert.equal(r.pillStates[0]?.caption, undefined, 'no caption before the first preview');
  });

  it('switching to hands-free keeps the caption (FR-DICT-41)', async () => {
    const r = rig();
    r.session.start();
    r.speak(3);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    r.session.switchToHandsFree();
    assert.equal(r.pillStates.at(-1)?.hint, strings.handsFreeHint);
    assert.equal(r.pillStates.at(-1)?.caption, PREVIEW);
  });

  it('the caption stays on "Transcrevendo…" and goes with the pill (criterion 18, D8)', async () => {
    const r = rig();
    r.session.start();
    r.speak(3);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    await r.release();
    const transcribing = r.pillStates.find((s) => s.state === 'transcribing');
    assert.equal(transcribing?.caption, PREVIEW);
    assert.equal(transcribing?.captionFreshAt, 0, 'first preview: every word is new (revision of 14/dez/2026)');
    assert.equal(r.pillStates.at(-1)?.tone, 'done', 'pasted: "Colado ✓"');
    assert.equal(r.pillStates.at(-1)?.caption, undefined);
  });

  it('releasing aborts the preview in flight; its late answer changes nothing (criterion 8)', async () => {
    const r = rig();
    r.session.start();
    r.speak(3);
    const preview = r.previews[0];
    r.session.stop();
    assert.equal(preview?.opts.signal?.aborted, true);
    preview?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    assert.equal(r.pillStates.some((s) => s.caption === PREVIEW), false);
    assert.equal(r.log.lines.find((l) => l.event === 'live_caption_partial')?.fields.outcome, 'aborted');
  });

  it('Esc drops the caption: "Cancelado" comes alone (criterion 18)', async () => {
    const r = rig();
    r.session.start();
    r.speak(3);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    r.speak(3);
    const inFlight = r.previews[1];
    r.session.cancel('escape');
    assert.equal(inFlight?.opts.signal?.aborted, true);
    assert.deepEqual(
      [r.pillStates.at(-1)?.state, r.pillStates.at(-1)?.message, r.pillStates.at(-1)?.caption],
      ['notice', strings.cancelled, undefined],
    );
  });

  it('an error of the final shows without the caption (criterion 18)', async () => {
    const r = rig({ final: { kind: 'error', code: 'network_error' } });
    r.session.start();
    r.speak(3);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    await r.release();
    assert.equal(r.pillStates.at(-1)?.state, 'error');
    assert.equal(r.pillStates.at(-1)?.caption, undefined);
  });

  it('the piece the recorder flushes on stop is dropped quietly', () => {
    const r = rig();
    r.session.start();
    r.speak(1);
    r.session.stop();
    assert.deepEqual(r.speak(1), ['ignored']);
  });

  it('the final is the same with and without the option, and never waits for a preview (criterion 12, FR-DICT-48)', async () => {
    const off = rig({ live: false });
    off.session.start();
    await off.release();
    const on = rig();
    on.session.start();
    on.speak(3); // a preview in flight, never answered
    await on.release();
    assert.deepEqual(on.inserted, off.inserted);
    assert.deepEqual(on.inserted, [FINAL]);
    assert.deepEqual(on.finals, off.finals, 'the same options for the final: no signal, timeout, retry or model');
    assert.deepEqual(on.saved.map((e) => e.text), [FINAL], 'the history has the final text only (criterion 14)');
  });

  it('a 429 of the final suspends the previews of the next dictation (criterion 11)', async () => {
    const r = rig({ final: { kind: 'error', code: 'rate_limited', status: 429 } });
    r.session.start();
    await r.release();
    assert.equal(r.pillStates.at(-1)?.state, 'error');
    const off = r.log.lines.find((l) => l.event === 'live_caption_off');
    assert.deepEqual(off?.fields.reason, 'rate_limited');
    assert.equal(off?.fields.cooldown_ms, 60_000);
    r.session.start();
    r.speak(3);
    assert.equal(r.previews.length, 0);
  });

  it('an accidental tap asks no preview (criterion 20)', async () => {
    const r = rig();
    r.session.start();
    r.speak(1);
    await r.release(400);
    assert.equal(r.previews.length, 0);
    assert.deepEqual(r.inserted, []);
  });

  it('no dictated word reaches the log (criterion 14, C1)', async () => {
    const r = rig();
    r.session.start();
    r.speak(3);
    r.previews[0]?.resolve({ kind: 'text', text: PREVIEW, audioSeconds: 3 });
    await settle();
    await r.release();
    assert.ok(!r.log.dump().includes('Zebracapivara'));
  });
});
