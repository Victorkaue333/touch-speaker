import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import { messageVisibleMs, SessionController } from '../main/session';
import { errorMessagesFor, strings } from '../main/strings';
import type { PillState } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// What the session shows on the pill around messages: how long an error stays, and the "Cancelado" of Esc.

function rig(hasCredentials = () => true) {
  const pillStates: PillState[] = [];
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: { hasCredentials, transcribe: async () => ({ kind: 'no_speech' }) },
    refiner: { refine: async (t: string) => t },
    inserter: { insert: async () => 'inserted' },
    pill: { setState: (s) => pillStates.push(s), send: () => undefined },
    log: new RecordingLog(),
  });
  return { session, pillStates };
}

describe('messageVisibleMs', () => {
  it('is 4 s plus 40 ms per character', () => {
    assert.equal(messageVisibleMs(''), 4000);
    assert.equal(messageVisibleMs('Falha ao gravar'), 4000 + 40 * 15);
  });

  it('never goes past 10 s', () => {
    assert.equal(messageVisibleMs('x'.repeat(500)), 10_000);
  });

  it('gives every error message of both systems between 4 and 10 s', () => {
    for (const platform of ['win32', 'darwin'] as const) {
      for (const message of Object.values(errorMessagesFor(platform)).filter(Boolean)) {
        const ms = messageVisibleMs(message);
        assert.ok(ms > 4000 && ms <= 10_000, `${message}: ${ms}`);
      }
    }
  });
});

describe('Esc while listening', () => {
  it('shows "Cancelado" as a notice for 600 ms, then hides', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    assert.deepEqual(
      pillStates.map((s) => [s.state, s.message]),
      [
        ['listening', strings.listening],
        ['notice', strings.cancelled],
      ],
    );
    t.mock.timers.tick(599);
    assert.equal(pillStates.at(-1)?.state, 'notice');
    t.mock.timers.tick(1);
    assert.equal(pillStates.at(-1)?.state, 'hidden');
    session.shutdown();
  });

  it('quitting while listening hides the pill without "Cancelado"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.shutdown();
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['listening', 'hidden'],
    );
  });
});

describe('a new dictation right after a message', () => {
  // The timer of the old message must never hide the pill of the new session.
  it('starting during "Cancelado" keeps the pill on "listening"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    t.mock.timers.tick(300);
    session.start();
    t.mock.timers.tick(10_000);
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['listening', 'notice', 'listening'],
    );
    session.shutdown();
  });

  it('starting while an error is on screen keeps the pill on "listening"', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let hasKey = false;
    const { session, pillStates } = rig(() => hasKey);
    session.start(); // no key: error message
    hasKey = true;
    t.mock.timers.tick(1000);
    session.start();
    t.mock.timers.tick(10_000);
    assert.deepEqual(
      pillStates.map((s) => s.state),
      ['error', 'listening'],
    );
    session.shutdown();
  });
});
