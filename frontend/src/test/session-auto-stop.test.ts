import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import { SessionController } from '../main/session';
import { strings } from '../main/strings';
import type { TranscribeOptions } from '../main/transcribe/transcriber';
import { Channel, type PillState } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// Spec ditado-por-voz §4.7 (revision of 13/dez/2026): the pill ends a hands-free recording by itself.

function rig() {
  const pillStates: PillState[] = [];
  const sent: string[] = [];
  const calls: TranscribeOptions[] = [];
  const inserted: string[] = [];
  const log = new RecordingLog();
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: {
      hasCredentials: () => true,
      transcribe: async (_audio, _mime, opts) => {
        calls.push(opts);
        return { kind: 'text', text: 'Pode mandar.', audioSeconds: 4 };
      },
    },
    refiner: { refine: async (t: string) => t },
    inserter: { insert: async (t) => (inserted.push(t), 'inserted') },
    pill: { setState: (s) => pillStates.push(s), send: (channel) => sent.push(channel) },
    log,
  });
  return { session, pillStates, sent, calls, inserted, log };
}

const audio = new Uint8Array([1, 2, 3]).buffer;

describe('hands-free auto-stop (spec ditado-por-voz §4.7)', () => {
  it('"silence" stops and transcribes as a second tap would, passing when voice was last heard', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates, calls, inserted, log } = rig();
    session.start();
    session.switchToHandsFree();
    const sessionId = (session as unknown as { sessionId: string }).sessionId;
    await session.onRecorderResult({ sessionId, audio, mimeType: 'audio/webm', durationMs: 4000, speechEndMs: 1500, autoStop: 'silence' });
    assert.deepEqual(calls, [{ language: 'pt', speechEndMs: 1500 }]);
    assert.deepEqual(inserted, ['Pode mandar.']);
    assert.ok(pillStates.some((s) => s.state === 'transcribing'));
    assert.deepEqual(
      log.events().filter((e) => e.startsWith('session_')),
      ['session_start', 'session_auto_stop', 'session_stop'],
    );
    session.shutdown();
  });

  it('"nothing_heard" ends with "Nada ouvido" and never calls the transcriber', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates, calls, sent } = rig();
    session.start();
    session.switchToHandsFree();
    const sessionId = (session as unknown as { sessionId: string }).sessionId;
    await session.onRecorderResult({ sessionId, audio: new ArrayBuffer(0), mimeType: 'audio/webm', durationMs: 8000, autoStop: 'nothing_heard' });
    assert.equal(calls.length, 0);
    assert.deepEqual([pillStates.at(-1)?.state, pillStates.at(-1)?.message], ['notice', strings.nothingHeard]);
    assert.deepEqual([pillStates.at(-1)?.tone, pillStates.at(-1)?.badge], ['silence', strings.badgeSilence]);
    assert.equal(session.phase(), 'idle');
    assert.ok(!sent.includes(Channel.RecorderStop));
    t.mock.timers.tick(600);
    assert.equal(pillStates.at(-1)?.state, 'hidden');
    session.shutdown();
  });

  it('a tap that got there first wins: "silence" afterwards is just the result', async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, calls, log } = rig();
    session.start();
    session.switchToHandsFree();
    session.stop();
    const sessionId = (session as unknown as { sessionId: string }).sessionId;
    await session.onRecorderResult({ sessionId, audio, mimeType: 'audio/webm', durationMs: 4000, autoStop: 'silence' });
    assert.equal(calls.length, 1);
    assert.ok(!log.events().includes('session_auto_stop'));
    session.shutdown();
  });
});
