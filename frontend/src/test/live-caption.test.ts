// TEST-032 — LiveCaptionController (spec legenda-ao-vivo, ADR-14) with a fake clock and a fake Transcriber:
// cadence, one in flight, 30 s, budget per minute/hour/day with the 10 s minimum, cooldown, failures, abort,
// captionTail and the recorder:chunk shape check. No timers: the cadence follows the audio pieces.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { asRecorderChunk, captionTail, freshStart, LIVE_CAPTION, LiveCaptionController, type LiveCaptionView } from '../main/live-caption';
import type { TranscribeOptions, TranscriptionResult } from '../main/transcribe/transcriber';
import { RecordingLog } from './history-fakes';

interface Call {
  bytes: number;
  opts: TranscribeOptions;
  resolve: (r: TranscriptionResult) => void;
}

function rig() {
  const clock = { now: 1_000_000 };
  const calls: Call[] = [];
  const log = new RecordingLog();
  const views: LiveCaptionView[] = [];
  const live = new LiveCaptionController({
    transcriber: {
      hasCredentials: () => true,
      transcribe: (audio, _mime, opts) =>
        new Promise<TranscriptionResult>((resolve) => {
          calls.push({ bytes: audio.byteLength, opts, resolve });
          // What GroqTranscriber does on abort: the fetch rejects and it answers network_error.
          opts.signal?.addEventListener('abort', () => resolve({ kind: 'error', code: 'network_error' }));
        }),
    },
    language: 'pt',
    log,
    now: () => clock.now,
  });
  let seq = 0;
  let session = 'session-a';
  const begin = (id = `session-${Math.random()}`) => {
    session = id;
    seq = 0;
    live.begin(id, (v) => views.push(v));
  };
  /** n pieces of 1 s each, 10 bytes each, the clock moving with them. */
  const speak = (n: number) => {
    const verdicts = [];
    for (let i = 0; i < n; i++) {
      clock.now += LIVE_CAPTION.chunkMs;
      verdicts.push(live.chunk({ sessionId: session, seq: seq++, mimeType: 'audio/webm;codecs=opus', data: new ArrayBuffer(10) }));
    }
    return verdicts;
  };
  const settle = () => new Promise((r) => setImmediate(r));
  const partials = () => log.lines.filter((l) => l.event === 'live_caption_partial').map((l) => l.fields);
  const offs = () => log.lines.filter((l) => l.event === 'live_caption_off').map((l) => l.fields);
  return { live, clock, calls, log, views, begin, speak, settle, partials, offs };
}

// Revision of 14/dez/2026: the words the last preview added are highlighted on the pill.
describe('freshStart', () => {
  it('first preview: every word is new', () => {
    assert.equal(freshStart('', 'bom dia', 'bom dia'), 0);
  });

  it('only the words after the shared run are new, ignoring case and punctuation', () => {
    assert.equal(freshStart('Bom dia, a gente', 'bom dia a gente sobe hoje', 'bom dia a gente sobe hoje'), 16);
  });

  it('nothing new → the caption length', () => {
    assert.equal(freshStart('bom dia.', 'Bom dia', 'Bom dia'), 7);
  });

  it('works on the cut tail: the last new words of the caption', () => {
    const before = 'palavra '.repeat(30).trim();
    const after = `${before} nova frase`;
    const caption = captionTail(after);
    assert.equal(caption.slice(freshStart(before, after, caption)), 'nova frase');
  });

  it('more new words than the caption holds → all of it', () => {
    const after = 'outra '.repeat(40).trim();
    assert.equal(freshStart('', after, captionTail(after)), 0);
  });
});

describe('captionTail (FR-DICT-54)', () => {
  it('keeps a short text as it is, with the spaces collapsed', () => {
    assert.equal(captionTail('  Olá,   mundo.\n'), 'Olá, mundo.');
  });

  it('a long text keeps its last words, cut at a word, with "…" at the start', () => {
    const words = Array.from({ length: 80 }, (_, i) => `palavra${i}`).join(' ');
    const tail = captionTail(words);
    assert.ok(tail.startsWith('…palavra'), tail);
    assert.ok(tail.endsWith('palavra79'));
    assert.ok(tail.length <= LIVE_CAPTION.captionChars, String(tail.length));
    assert.ok(words.endsWith(tail.slice(1)), 'whole words only');
  });

  it('300 characters fit the two lines (criterion 16)', () => {
    const tail = captionTail('a gente sobe o deploy amanhã '.repeat(11));
    assert.ok(tail.length <= LIVE_CAPTION.captionChars && tail.startsWith('…'));
  });

  it('a single word longer than the room is cut, not dropped', () => {
    const tail = captionTail('x'.repeat(300));
    assert.equal(tail, `…${'x'.repeat(LIVE_CAPTION.captionChars - 1)}`);
  });
});

describe('asRecorderChunk (FR-DICT-53, TEST-035)', () => {
  const ok = { sessionId: 's', seq: 0, mimeType: 'audio/webm;codecs=opus', data: new ArrayBuffer(4) };

  it('accepts the contract, a typed array included', () => {
    assert.deepEqual(asRecorderChunk(ok), ok);
    assert.equal(asRecorderChunk({ ...ok, data: new Uint8Array(4) })?.data.byteLength, 4);
  });

  it('refuses a wrong shape, an empty piece and a piece over 256 KB', () => {
    for (const payload of [
      null,
      'x',
      { ...ok, sessionId: 1 },
      { ...ok, seq: -1 },
      { ...ok, seq: 1.5 },
      { ...ok, seq: '0' },
      { ...ok, mimeType: 'text/plain' },
      { ...ok, data: 'audio' },
      { ...ok, data: new ArrayBuffer(0) },
      { ...ok, data: new ArrayBuffer(300 * 1024) },
    ]) {
      assert.equal(asRecorderChunk(payload), null, JSON.stringify(payload));
    }
    assert.ok(asRecorderChunk({ ...ok, data: new ArrayBuffer(LIVE_CAPTION.maxChunkBytes) }));
  });
});

describe('LiveCaptionController — cadence (FR-DICT-37, 38, 40)', () => {
  it('a 10 s dictation asks previews at 3, 6 and 9 s, never two in flight (criterion 3)', async () => {
    const r = rig();
    r.begin();
    r.speak(2);
    assert.equal(r.calls.length, 0, 'nothing before 3 s (criterion 20)');
    r.speak(1);
    assert.equal(r.calls.length, 1);
    assert.equal(r.calls[0]?.bytes, 30, 'the prefix 0…2');
    r.calls[0]?.resolve({ kind: 'text', text: 'um', audioSeconds: 3 });
    await r.settle();
    r.speak(3);
    assert.equal(r.calls.length, 2);
    r.calls[1]?.resolve({ kind: 'text', text: 'um dois', audioSeconds: 6 });
    await r.settle();
    r.speak(3);
    assert.equal(r.calls.length, 3);
    assert.equal(r.calls[2]?.bytes, 90);
  });

  it('the preview goes out with the turbo model, a 4 s timeout, no retry and an abort signal', () => {
    const r = rig();
    r.begin();
    r.speak(3);
    const opts = r.calls[0]?.opts;
    assert.equal(opts?.language, 'pt');
    assert.equal(opts?.model, 'whisper-large-v3-turbo');
    assert.equal(opts?.timeoutMs, 4000);
    assert.equal(opts?.retry, false);
    assert.ok(opts?.signal instanceof AbortSignal);
  });

  it('a tick with a preview in flight is skipped; the next piece after it returns asks again', async () => {
    const r = rig();
    r.begin();
    r.speak(6);
    assert.equal(r.calls.length, 1, 'the 6 s tick is skipped: 3 s still in flight');
    r.calls[0]?.resolve({ kind: 'text', text: 'um', audioSeconds: 3 });
    await r.settle();
    r.speak(1);
    assert.equal(r.calls.length, 2);
    assert.equal(r.calls[1]?.bytes, 70);
  });
});

describe('LiveCaptionController — what reaches the pill (FR-DICT-41, 42, 39)', () => {
  it('shows the text, cut, and replaces it whole', async () => {
    const r = rig();
    r.begin();
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'text', text: 'a gente sobe', audioSeconds: 3 });
    await r.settle();
    r.speak(3);
    r.calls[1]?.resolve({ kind: 'text', text: 'a gente desce', audioSeconds: 6 });
    await r.settle();
    assert.deepEqual(r.views, [
      { caption: 'a gente sobe', frozen: false, freshAt: 0 },
      { caption: 'a gente desce', frozen: false, freshAt: 8 },
    ]);
    assert.deepEqual(r.partials().map((p) => p.outcome), ['shown', 'shown']);
  });

  it('no speech keeps the caption before (criterion 7)', async () => {
    const r = rig();
    r.begin();
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'text', text: 'primeira', audioSeconds: 3 });
    await r.settle();
    r.speak(3);
    r.calls[1]?.resolve({ kind: 'no_speech' });
    await r.settle();
    assert.deepEqual(r.views, [{ caption: 'primeira', frozen: false, freshAt: 0 }]);
    assert.equal(r.partials()[1]?.outcome, 'empty');
  });

  it('from 30 s on no preview is asked, the last caption stays dimmed, limit_30s is logged (criterion 4)', async () => {
    const r = rig();
    r.begin('session-long');
    for (let i = 0; i < 9; i++) {
      r.speak(3);
      r.calls.at(-1)?.resolve({ kind: 'text', text: `parte ${i}`, audioSeconds: 3 });
      await r.settle();
    }
    assert.equal(r.calls.length, 9, '3, 6, …, 27 s');
    r.speak(30);
    assert.equal(r.calls.length, 9, 'at most 9 previews per dictation (NFR-08 consumption)');
    assert.deepEqual(r.views.at(-1), { caption: 'parte 8', frozen: true, freshAt: 7 });
    assert.deepEqual(r.offs(), [{ session: 'session-', reason: 'limit_30s' }]);
  });

  it('the log has numbers and codes only, never the text (criterion 14)', async () => {
    const r = rig();
    r.begin('abcdefgh-rest');
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'text', text: 'segredo ditado', audioSeconds: 3 });
    await r.settle();
    const line = r.partials()[0];
    assert.deepEqual(Object.keys(line ?? {}).sort(), ['audio_ms', 'latency_ms', 'outcome', 'seq', 'session']);
    assert.deepEqual({ ...line, latency_ms: 0 }, { session: 'abcdefgh', seq: 2, audio_ms: 3000, latency_ms: 0, outcome: 'shown' });
    assert.ok(!JSON.stringify(r.log.lines).includes('segredo'));
  });
});

describe('LiveCaptionController — end of the recording (FR-DICT-43, 52)', () => {
  it('end() aborts the preview in flight; its late answer never reaches the pill (criterion 8)', async () => {
    const r = rig();
    r.begin();
    r.speak(3);
    const call = r.calls[0];
    r.live.end();
    assert.equal(call?.opts.signal?.aborted, true);
    call?.resolve({ kind: 'text', text: 'tarde demais', audioSeconds: 3 });
    await r.settle();
    assert.deepEqual(r.views, []);
    assert.equal(r.partials()[0]?.outcome, 'aborted');
  });

  it('an abort is not a failure, and pieces after end() are refused', async () => {
    const r = rig();
    r.begin('session-x');
    r.speak(3);
    r.live.end();
    await r.settle();
    assert.deepEqual(r.offs(), []);
    assert.deepEqual(r.live.chunk({ sessionId: 'session-x', seq: 3, mimeType: 'audio/webm', data: new ArrayBuffer(1) }), 'rejected');
  });
});

describe('LiveCaptionController — failures (FR-DICT-44, 45, 46)', () => {
  it('one failure is silent; two in a row stop the previews of the dictation (criterion 9)', async () => {
    const r = rig();
    r.begin('session-net');
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'error', code: 'network_error' });
    await r.settle();
    r.speak(3);
    assert.equal(r.calls.length, 2);
    r.calls[1]?.resolve({ kind: 'error', code: 'invalid_api_key', status: 401 });
    await r.settle();
    r.speak(6);
    assert.equal(r.calls.length, 2);
    assert.deepEqual(r.offs(), [{ session: 'session-', reason: 'failures' }]);
    assert.deepEqual(r.views, []);
  });

  it('a success between failures resets the count', async () => {
    const r = rig();
    r.begin();
    for (const result of [
      { kind: 'error', code: 'network_error' },
      { kind: 'no_speech' },
      { kind: 'error', code: 'provider_error', status: 503 },
    ] as TranscriptionResult[]) {
      r.speak(3);
      r.calls.at(-1)?.resolve(result);
      await r.settle();
    }
    r.speak(3);
    assert.equal(r.calls.length, 4);
  });

  it('a 429 stops the dictation and suspends every dictation for retry-after (criterion 10)', async () => {
    const r = rig();
    r.begin('session-429');
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'error', code: 'rate_limited', status: 429, retryAfterMs: 20_000 });
    await r.settle();
    r.speak(6);
    assert.equal(r.calls.length, 1);
    assert.deepEqual(r.offs(), [{ session: 'session-', reason: 'rate_limited', cooldown_ms: 20_000 }]);

    r.begin('session-next');
    r.speak(3); // 9 s after the 429: still suspended
    assert.equal(r.calls.length, 1);
    r.clock.now += 12_000;
    r.speak(1);
    assert.equal(r.calls.length, 2, 'after 20 s the previews come back');
  });

  it('a 429 without retry-after suspends for 60 s', async () => {
    const r = rig();
    r.begin();
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'error', code: 'rate_limited', status: 429 });
    await r.settle();
    assert.equal(r.offs()[0]?.cooldown_ms, 60_000);
    r.begin();
    r.clock.now += 50_000;
    r.speak(3);
    assert.equal(r.calls.length, 1);
    r.clock.now += 10_000;
    r.speak(1);
    assert.equal(r.calls.length, 2);
  });

  it('a 429 of the final suspends the previews for 60 s (criterion 11)', () => {
    const r = rig();
    r.live.rateLimited('final-ab');
    assert.deepEqual(r.offs(), [{ session: 'final-ab', reason: 'rate_limited', cooldown_ms: 60_000 }]);
    r.begin();
    r.speak(3);
    assert.equal(r.calls.length, 0);
  });

  it('a 400 means Groq does not take the partial recording: previews off until restart (T1 fallback)', async () => {
    const r = rig();
    r.begin('session-400');
    r.speak(3);
    r.calls[0]?.resolve({ kind: 'error', code: 'provider_error', status: 400 });
    await r.settle();
    assert.equal(r.live.enabled(), false);
    assert.deepEqual(r.offs(), [{ session: 'session-', reason: 'refused' }]);
    r.begin();
    assert.deepEqual(r.speak(6), Array(6).fill('ignored'));
    assert.equal(r.calls.length, 1);
  });
});

describe('LiveCaptionController — app budget (FR-DICT-49, D14)', () => {
  /** One preview per dictation of 3 s, answered at once. */
  const shortDictation = async (r: ReturnType<typeof rig>) => {
    r.begin();
    r.speak(3);
    r.calls.at(-1)?.resolve({ kind: 'no_speech' });
    await r.settle();
  };

  it('at most 10 previews in a minute; the 11th is skipped and logged as budget (criterion 13)', async () => {
    const r = rig();
    for (let i = 0; i < 11; i++) await shortDictation(r); // 3 s apart → 11 in 33 s
    assert.equal(r.calls.length, 10);
    assert.equal(r.offs().at(-1)?.reason, 'budget');
    r.clock.now += 60_000;
    await shortDictation(r);
    assert.equal(r.calls.length, 11, 'a minute later there is room again');
  });

  it('3 600 billed seconds per hour, each preview counted as at least 10 s', async () => {
    const r = rig();
    // 360 previews × 10 s = 3 600 s: the hour is full. Spread so the per-minute cap never trips (7 s apart).
    for (let i = 0; i < 360; i++) {
      await shortDictation(r);
      r.clock.now += 4000;
    }
    assert.equal(r.calls.length, 360);
    r.clock.now += 1000;
    await shortDictation(r);
    assert.equal(r.calls.length, 360, 'the 361st would pass 3 600 s in the hour');
  });

  it('14 400 billed seconds in 24 h', async () => {
    const r = rig();
    // 4 hours of 3 600 s, each hour spread out, then the day is full even with a fresh hour.
    for (let hour = 0; hour < 4; hour++) {
      for (let i = 0; i < 360; i++) {
        await shortDictation(r);
        r.clock.now += 4000;
      }
      r.clock.now += 60 * 60_000;
    }
    assert.equal(r.calls.length, 1440);
    await shortDictation(r);
    assert.equal(r.calls.length, 1440);
    r.clock.now += 24 * 60 * 60_000;
    await shortDictation(r);
    assert.equal(r.calls.length, 1441, 'after 24 h the oldest expire');
  });
});

describe('LiveCaptionController — pieces (FR-DICT-53)', () => {
  it('a gap, a repeat or another session is refused; a gap stops the previews (chunk_gap)', () => {
    const r = rig();
    r.begin('session-gap');
    r.speak(1);
    assert.equal(r.live.chunk({ sessionId: 'other', seq: 1, mimeType: 'audio/webm', data: new ArrayBuffer(1) }), 'rejected');
    assert.equal(r.live.chunk({ sessionId: 'session-gap', seq: 5, mimeType: 'audio/webm', data: new ArrayBuffer(1) }), 'rejected');
    assert.deepEqual(r.offs(), [{ session: 'session-', reason: 'chunk_gap' }]);
    // Afterwards the pieces are dropped quietly and nothing is asked.
    assert.equal(r.live.chunk({ sessionId: 'session-gap', seq: 1, mimeType: 'audio/webm', data: new ArrayBuffer(1) }), 'ignored');
    assert.equal(r.calls.length, 0);
  });
});
