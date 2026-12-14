import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import { DictionaryService, type DictionaryPort, type DictionarySnapshot } from '../main/dictionary/service';
import type { DictionaryStore } from '../main/dictionary/store';
import type { HistoryEntryInput } from '../main/history/service';
import { LiveCaptionController } from '../main/live-caption';
import { SessionController, type SessionDeps } from '../main/session';
import type { TranscribeOptions, TranscriptionResult } from '../main/transcribe/transcriber';
import { Channel, type RecorderStartPayload } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// TEST-046 — spec docs/spec/features/dicionario-pessoal.md §8 (FR-VOCAB-13, 14, 19…26; criteria 8, 10, 16–18, 21–23):
// the dictionary between the punctuation commands and the Refiner, the `prompt` to the transcription, the redo on a
// 400, the echo, and that the database is never read during a dictation. Synthetic, distinctive words, so the log
// check (C1) cannot pass by accident.

interface Rig {
  session: SessionController;
  log: RecordingLog;
  calls: TranscribeOptions[];
  refined: string[];
  inserted: string[];
  saved: HistoryEntryInput[];
  sessionId: () => string;
}

let rigs: Rig[] = [];
afterEach(() => {
  for (const r of rigs) r.session.shutdown();
  rigs = [];
});

function rig(answers: TranscriptionResult[], extra: Partial<SessionDeps> = {}): Rig {
  const calls: TranscribeOptions[] = [];
  const refined: string[] = [];
  const inserted: string[] = [];
  const saved: HistoryEntryInput[] = [];
  let started: RecorderStartPayload | null = null;
  const log = new RecordingLog();
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: {
      hasCredentials: () => true,
      transcribe: async (_audio, _mime, opts) => {
        calls.push(opts);
        return answers.shift() ?? { kind: 'error', code: 'provider_error' };
      },
    },
    refiner: {
      refine: async (text: string) => {
        refined.push(text);
        return text;
      },
    },
    inserter: {
      insert: async (text: string) => {
        inserted.push(text);
        return 'inserted';
      },
    },
    pill: {
      setState: () => {},
      send: (channel, payload) => {
        if (channel === Channel.RecorderStart) started = payload as RecorderStartPayload;
      },
    },
    log,
    now: () => Date.parse('2026-12-14T12:00:00.000Z'),
    history: { save: (entry) => saved.push(entry) },
    ...extra,
  });
  const r: Rig = { session, log, calls, refined, inserted, saved, sessionId: () => started?.sessionId ?? '' };
  rigs.push(r);
  return r;
}

async function dictate(r: Rig): Promise<void> {
  r.session.start();
  r.session.stop();
  await r.session.onRecorderResult({ sessionId: r.sessionId(), audio: new ArrayBuffer(64), mimeType: 'audio/webm', durationMs: 4200 });
}

const text = (t: string): TranscriptionResult => ({ kind: 'text', text: t, audioSeconds: 4 });
const done = (r: Rig) => r.log.lines.find((l) => l.event === 'dictation_done');

/** A dictionary in memory, through the real service, over a store that fails the test if read after startup. */
function memoryDictionary(pairs: [string, string][]): DictionaryService {
  let rows = pairs.map(([heard, written], i) => ({ id: `id-${i}`, heard, written, createdAt: `2026-12-1${i}T00:00:00.000Z` })).reverse();
  let loaded = false;
  const store: DictionaryStore = {
    list: () => {
      assert.ok(!loaded, 'the database is read only at startup (NFR performance)');
      loaded = true;
      return rows;
    },
    add: (row) => {
      rows = [row, ...rows];
      return 'added';
    },
    remove: () => true,
  };
  return new DictionaryService({ store, log: new RecordingLog() });
}

describe('SessionController with the personal dictionary (TEST-046)', () => {
  it('commands → dictionary → Refiner; the corrected text is pasted and goes to the history (crit. 11, 18)', async () => {
    const order: string[] = [];
    const dictionary = memoryDictionary([['zebra capivara', 'ZebraCapivara']]);
    const r = rig([text('Abre o Zebra, capivara vírgula já.')], {
      dictionary,
      textCommands: (t) => {
        order.push('commands');
        return { text: t.replace(' vírgula', ','), commands: 1 };
      },
    });
    await dictate(r);
    assert.deepEqual(order, ['commands']);
    assert.deepEqual(r.refined, ['Abre o ZebraCapivara, já.']);
    assert.deepEqual(r.inserted, ['Abre o ZebraCapivara, já.']);
    assert.equal(r.saved[0]?.text, 'Abre o ZebraCapivara, já.');
    assert.equal(r.calls[0]?.prompt, 'ZebraCapivara');
    assert.deepEqual({ dictionary: done(r)?.fields.dictionary, prompt_terms: done(r)?.fields.prompt_terms }, { dictionary: 1, prompt_terms: 1 });
    for (const word of ['zebra', 'Zebra', 'capivara', 'ZebraCapivara']) assert.ok(!r.log.dump().includes(word), word);
  });

  it('two replacements and three terms in the prompt: dictionary 2, prompt_terms 3 (crit. 17)', async () => {
    const dictionary = memoryDictionary([
      ['groque', 'Groq'],
      ['uísper', 'Whisper'],
      ['vê esse code', 'VS Code'],
    ]);
    const r = rig([text('groque e uísper')], { dictionary });
    await dictate(r);
    assert.equal(r.calls[0]?.prompt, 'Groq, Whisper, VS Code');
    assert.deepEqual(r.inserted, ['Groq e Whisper']);
    assert.equal(done(r)?.fields.dictionary, 2);
    assert.equal(done(r)?.fields.prompt_terms, 3);
  });

  it('no dictionary, or an unavailable one: the request and the text of today, 0 and 0 (crit. 8, 20)', async () => {
    for (const dictionary of [undefined, { current: () => null, refusePrompt: () => assert.fail('not refused') }]) {
      const r = rig([text('groque')], dictionary ? { dictionary } : {});
      await dictate(r);
      assert.ok(!('prompt' in (r.calls[0] ?? {})), 'no prompt key at all');
      assert.deepEqual(r.inserted, ['groque']);
      assert.equal(done(r)?.fields.dictionary, 0);
      assert.equal(done(r)?.fields.prompt_terms, 0);
    }
  });

  it('the snapshot is taken once, before the transcription: a pair added meanwhile counts from the next one (crit. 10)', async () => {
    const dictionary = memoryDictionary([]);
    let resolve: (r: TranscriptionResult) => void = () => {};
    const r = rig([], {
      dictionary,
      transcriber: { hasCredentials: () => true, transcribe: () => new Promise((res) => (resolve = res)) },
    });
    r.session.start();
    r.session.stop();
    const running = r.session.onRecorderResult({ sessionId: r.sessionId(), audio: new ArrayBuffer(64), mimeType: 'audio/webm', durationMs: 4200 });
    assert.ok(dictionary.add('groque', 'Groq').ok);
    resolve(text('groque'));
    await running;
    assert.deepEqual(r.inserted, ['groque']);
    const next = rig([text('groque')], { dictionary });
    await dictate(next);
    assert.deepEqual(next.inserted, ['Groq']);
  });

  it('a throwing step: the text that came in is pasted, dictionary_failed with the name only, no error (crit. 16)', async () => {
    const snapshot: DictionarySnapshot = {
      prompt: null,
      promptTerms: 0,
      apply: () => {
        throw new TypeError('quebrou zebracapivara');
      },
    };
    const dictionary: DictionaryPort = { current: () => snapshot, refusePrompt: () => {} };
    const r = rig([text('zebracapivara')], { dictionary });
    await dictate(r);
    assert.deepEqual(r.inserted, ['zebracapivara']);
    const failed = r.log.lines.find((l) => l.event === 'dictionary_failed');
    assert.equal(failed?.fields.name, 'TypeError');
    assert.ok(!r.log.dump().includes('zebracapivara'));
    assert.ok(!r.log.events().includes('session_error'));
  });

  it('a 400 to the prompt: redone once without it, pasted, prompt off until restart (crit. 21)', async () => {
    const dictionary = memoryDictionary([['groque', 'Groq']]);
    const r = rig([{ kind: 'error', code: 'provider_error', status: 400 }, text('groque')], { dictionary });
    await dictate(r);
    assert.equal(r.calls.length, 2);
    assert.equal(r.calls[0]?.prompt, 'Groq');
    assert.ok(!('prompt' in (r.calls[1] ?? {})));
    assert.deepEqual(r.inserted, ['Groq'], 'the replacements still apply');
    assert.ok(r.log.events().includes('dictionary_prompt_refused'));
    assert.equal(done(r)?.fields.prompt_terms, 0);
    const next = rig([text('groque')], { dictionary });
    await dictate(next);
    assert.ok(!('prompt' in (next.calls[0] ?? {})), 'off until the app restarts');
    assert.deepEqual(next.inserted, ['Groq']);
  });

  it('a 400 on the redo too: the dictation fails as today, the prompt stays on (crit. 21)', async () => {
    const dictionary = memoryDictionary([['groque', 'Groq']]);
    const bad: TranscriptionResult = { kind: 'error', code: 'provider_error', status: 400 };
    const r = rig([bad, bad], { dictionary });
    await dictate(r);
    assert.equal(r.calls.length, 2);
    assert.deepEqual(r.inserted, []);
    assert.ok(!r.log.events().includes('dictionary_prompt_refused'));
    assert.equal(r.log.lines.find((l) => l.event === 'session_error')?.fields.code, 'provider_error');
    const next = rig([text('x')], { dictionary });
    await dictate(next);
    assert.equal(next.calls[0]?.prompt, 'Groq');
  });

  it('other errors with a prompt are not redone', async () => {
    const dictionary = memoryDictionary([['groque', 'Groq']]);
    const r = rig([{ kind: 'error', code: 'rate_limited', status: 429 }], { dictionary });
    await dictate(r);
    assert.equal(r.calls.length, 1);
  });

  it('the whole prompt back as the text: nothing pasted, session_empty; one term back is pasted (crit. 22)', async () => {
    const two = memoryDictionary([
      ['uísper', 'Whisper'],
      ['vê esse code', 'VS Code'],
    ]);
    const echo = rig([text('Whisper, VS Code.')], { dictionary: two });
    await dictate(echo);
    assert.deepEqual(echo.inserted, []);
    assert.equal(echo.log.lines.find((l) => l.event === 'session_empty')?.fields.code, 'no_speech');
    const one = rig([text('VS Code.')], { dictionary: memoryDictionary([['vê esse code', 'VS Code']]) });
    await dictate(one);
    assert.deepEqual(one.inserted, ['VS Code.']);
  });

  it('the previews of the live caption go without prompt (FR-VOCAB-26, crit. 23)', async () => {
    const calls: TranscribeOptions[] = [];
    const live = new LiveCaptionController({
      transcriber: {
        hasCredentials: () => true,
        transcribe: async (_audio, _mime, opts) => {
          calls.push(opts);
          return text('groque');
        },
      },
      language: 'pt',
      log: new RecordingLog(),
    });
    live.begin('s', () => {});
    for (let seq = 0; seq < 4; seq++) live.chunk({ sessionId: 's', seq, mimeType: 'audio/webm;codecs=opus', data: new ArrayBuffer(10) });
    await new Promise((resolve) => setImmediate(resolve));
    live.end();
    assert.ok(calls.length > 0);
    for (const opts of calls) assert.ok(!('prompt' in opts));
  });
});
