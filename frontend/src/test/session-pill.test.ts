import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { DEFAULT_CONFIG } from '../main/config';
import { messageVisibleMs, SessionController } from '../main/session';
import { errorMessagesFor, strings } from '../main/strings';
import type { PillAppearance } from '../shared/appearance';
import type { PillState } from '../shared/ipc';
import { RecordingLog } from './history-fakes';

// What the session shows on the pill around messages: how long an error stays, and the "Cancelado" of Esc.

function rig(hasCredentials = () => true, pillAppearance?: () => PillAppearance) {
  const pillStates: PillState[] = [];
  const session = new SessionController({
    config: structuredClone(DEFAULT_CONFIG),
    transcriber: { hasCredentials, transcribe: async () => ({ kind: 'no_speech' }) },
    refiner: { refine: async (t: string) => t },
    inserter: { insert: async () => 'inserted' },
    pill: { setState: (s) => pillStates.push(s), send: () => undefined },
    log: new RecordingLog(),
    ...(pillAppearance ? { pillAppearance } : {}),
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

// TEST-novo-6 — spec aparencia-personalizavel FR-UI-65 (crit. 26): the colours of the pill go in every pill:state,
// read when it is sent; no new channel.
describe('the colours of the pill in pill:state (FR-UI-65)', () => {
  it('without a reader, every state carries Grafite and Teal — the pill as before', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { session, pillStates } = rig();
    session.start();
    session.cancel('escape');
    t.mock.timers.tick(600);
    assert.equal(pillStates.length, 3);
    for (const state of pillStates) assert.deepEqual(state.pillAppearance, { background: 'grafite', meter: 'teal' });
  });

  it('each state reads the reader when it is sent: a change shows in the next state, the current one is not resent', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    let colours: PillAppearance = { background: 'azul', meter: 'branco' };
    const { session, pillStates } = rig(() => true, () => colours);
    session.start();
    assert.deepEqual(pillStates.at(-1)?.pillAppearance, { background: 'azul', meter: 'branco' });
    colours = { background: 'laranja', meter: 'branco' };
    assert.equal(pillStates.length, 1, 'a colour change alone sends nothing');
    session.cancel('escape');
    assert.deepEqual(
      pillStates.map((s) => [s.state, s.pillAppearance.background]),
      [
        ['listening', 'azul'],
        ['notice', 'laranja'],
      ],
    );
    session.shutdown();
  });

  it('the preload of the pill gets no new channel: the colours ride on pill:state', () => {
    const preload = readFileSync(path.join(__dirname, '..', '..', 'src', 'preload', 'pill.ts'), 'utf8');
    const channels = [...preload.matchAll(/'([a-z-]+:[a-z-]+)'/g)].map((m) => m[1]).sort();
    assert.deepEqual(channels, ['pill:state', 'recorder:cancel', 'recorder:error', 'recorder:result', 'recorder:start', 'recorder:started', 'recorder:stop']);
    const pill = readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', 'pill.ts'), 'utf8');
    assert.match(pill, /pillEl\.dataset\.pillBg = state\.pillAppearance\.background;\s+pillEl\.dataset\.pillMeter = state\.pillAppearance\.meter;\s+pillEl\.dataset\.state = state\.state;/);
  });

  it('the meter bars read as bars at rest, in the colour of the meter (not dots)', () => {
    const src = (name: string) => readFileSync(path.join(__dirname, '..', '..', 'src', 'renderer', name), 'utf8');
    const rest = Number(src('pill.ts').match(/const BAR_REST = ([\d.]+);/)?.[1]);
    const bar = src('pill.css').match(/\.bars span \{([^}]*)\}/)?.[1] ?? '';
    const px = (prop: string) => Number(bar.match(new RegExp(`${prop}: (\\d+)px`))?.[1]);
    // pill.css rests where pill.ts rests, or the bars jump when the meter starts.
    assert.equal(Number(bar.match(/transform: scaleY\(([\d.]+)\)/)?.[1]), rest);
    assert.ok(rest >= 0.35, `BAR_REST ${rest}`);
    assert.ok(px('height') * rest >= 1.5 * px('width'), 'a resting bar is taller than wide');
    assert.match(bar, /background: var\(--ts-recording\)/);
    assert.match(src('pill.css').match(/\.dot \{([^}]*)\}/)?.[1] ?? '', /background: var\(--ts-recording\)/);
  });
});
