import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import type { HistoryEntryInput } from '../main/history/service';
import { SessionController, type SessionDeps } from '../main/session';
import { voiceCommandsFor } from '../main/voice-commands';
import { Channel, type PillState, type RecorderStartPayload } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// TEST-031 — spec docs/spec/features/pontuacao-por-voz.md §8 option B (FR-DICT-14, 27, 28, 32, 33; crit. 13, 14,
// 18, 19, 21): the step runs between the transcription and the Refiner. The words are distinctive so the log
// check (C1) cannot pass by accident.

const WHISPER = 'Zebracapivara, vírgula, tudo bem, ponto de interrogação. Nova linha, abraços.';
const PROCESSED = 'Zebracapivara, tudo bem?\nAbraços.';

interface Rig {
  session: SessionController;
  log: RecordingLog;
  refined: string[];
  inserted: string[];
  saved: HistoryEntryInput[];
  pillStates: PillState[];
  sessionId: () => string;
}

let rigs: Rig[] = [];
afterEach(() => {
  for (const r of rigs) r.session.shutdown();
  rigs = [];
});

function rig(textCommands?: SessionDeps['textCommands']): Rig {
  const refined: string[] = [];
  const inserted: string[] = [];
  const saved: HistoryEntryInput[] = [];
  const pillStates: PillState[] = [];
  let started: RecorderStartPayload | null = null;
  const log = new RecordingLog();
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: { hasCredentials: () => true, transcribe: async () => ({ kind: 'text', text: WHISPER, audioSeconds: 4 }) },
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
      setState: (s) => pillStates.push(s),
      send: (channel, payload) => {
        if (channel === Channel.RecorderStart) started = payload as RecorderStartPayload;
      },
    },
    log,
    now: () => Date.parse('2026-12-13T12:00:00.000Z'),
    history: { save: (entry) => saved.push(entry) },
    textCommands,
  });
  const r: Rig = { session, log, refined, inserted, saved, pillStates, sessionId: () => started?.sessionId ?? '' };
  rigs.push(r);
  return r;
}

async function dictate(r: Rig): Promise<void> {
  r.session.start();
  r.session.stop();
  await r.session.onRecorderResult({ sessionId: r.sessionId(), audio: new ArrayBuffer(64), mimeType: 'audio/webm', durationMs: 4200 });
}

const done = (r: Rig) => r.log.lines.find((l) => l.event === 'dictation_done');
const assertNoTextInLog = (r: Rig) => {
  const dump = r.log.dump();
  for (const word of ['zebracapivara', 'Zebracapivara', 'abraços', 'Abraços', 'vírgula']) assert.ok(!dump.includes(word), word);
};

describe('SessionController with the spoken punctuation step (pontuacao-por-voz)', () => {
  it('the step runs before the Refiner; the processed text is inserted and goes to the history (crit. 14, 18)', async () => {
    const r = rig(voiceCommandsFor({ voiceCommands: true, language: 'pt' }));
    await dictate(r);
    assert.deepEqual(r.refined, [PROCESSED]);
    assert.deepEqual(r.inserted, [PROCESSED]);
    assert.equal(r.saved[0]?.text, PROCESSED);
    assert.equal(done(r)?.fields.commands, 3);
    assert.equal(done(r)?.fields.chars, PROCESSED.length);
    assertNoTextInLog(r);
  });

  it('without the step (option off or another language), the text of today and commands 0 (crit. 14, 17, 19)', async () => {
    for (const step of [voiceCommandsFor({ voiceCommands: false, language: 'pt' }), voiceCommandsFor({ voiceCommands: true, language: 'en' })]) {
      const r = rig(step);
      await dictate(r);
      assert.deepEqual(r.inserted, [WHISPER]);
      assert.equal(r.saved[0]?.text, WHISPER);
      assert.equal(done(r)?.fields.commands, 0);
    }
  });

  it('a step that throws inserts the text as Whisper returned it, logs only the error name, shows no error (crit. 13)', async () => {
    const r = rig(() => {
      throw new RangeError('boom zebracapivara');
    });
    await dictate(r);
    assert.deepEqual(r.inserted, [WHISPER]);
    const failed = r.log.lines.find((l) => l.event === 'voice_commands_failed');
    assert.equal(failed?.level, 'warn');
    assert.deepEqual(Object.keys(failed?.fields ?? {}).sort(), ['name', 'session']);
    assert.equal(failed?.fields.name, 'RangeError');
    assert.equal(done(r)?.fields.commands, 0);
    assert.ok(!r.log.events().includes('session_error'));
    assert.ok(!r.log.events().includes('session_exception'));
    assert.ok(!r.pillStates.some((s) => s.state === 'error'));
    assertNoTextInLog(r);
  });
});
