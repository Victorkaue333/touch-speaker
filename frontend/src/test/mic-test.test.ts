import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { LogPort } from '../main/logger';
import {
  asMicTestStopInput,
  HEARD_MS,
  HEARD_RMS,
  LEVEL_INTERVAL_MS,
  MAX_LEVELS_PER_SECOND,
  MIC_TEST_GRACE_MS,
  MIC_TEST_MS,
  MicTestArbiter,
} from '../main/mic-test';
import { Channel } from '../shared/ipc';

// TEST-050 — spec docs/spec/features/microfone-e-atalho.md §14 (FR-UI-71…79; D4, D5, D12; NFR-14, 15, 19).

function harness(idle = true) {
  const pill: [string, unknown][] = [];
  const win: [string, unknown][] = [];
  const logs: [string, Record<string, unknown>][] = [];
  const timers: { fn: () => void; ms: number; cancelled: boolean }[] = [];
  let clock = 10_000;
  let n = 0;
  const log: LogPort = {
    info: (event: string, fields: Record<string, unknown> = {}) => logs.push([event, fields]),
    warn: () => {},
    error: () => {},
  } as unknown as LogPort;
  const arbiter = new MicTestArbiter({
    isIdle: () => idle,
    toPill: (c, p) => pill.push([c, p]),
    toWindow: (c, p) => win.push([c, p]),
    log,
    schedule: (fn, ms) => {
      const t = { fn, ms, cancelled: false };
      timers.push(t);
      return () => {
        t.cancelled = true;
      };
    },
    now: () => clock,
    newId: () => `t${++n}`,
  });
  const run = (ms: number) => {
    for (const t of timers.filter((x) => x.ms === ms && !x.cancelled)) t.fn();
  };
  const levels = (count: number, level: number, testId = 't1') => {
    for (let i = 0; i < count; i++) {
      clock += LEVEL_INTERVAL_MS;
      arbiter.onLevel({ testId, level });
    }
  };
  return { arbiter, pill, win, logs, timers, run, levels, setIdle: (v: boolean) => (idle = v) };
}

describe('MicTestArbiter (TEST-050)', () => {
  it('starts in the pill with the chosen device and 5 s; one at a time', () => {
    const h = harness();
    assert.deepEqual(h.arbiter.start('usb-1'), { ok: true, testId: 't1', durationMs: MIC_TEST_MS });
    assert.equal(MIC_TEST_MS, 5000);
    assert.deepEqual(h.pill, [[Channel.MicTestStart, { testId: 't1', deviceId: 'usb-1', durationMs: 5000 }]]);
    assert.deepEqual(h.arbiter.start(null), { ok: false, code: 'busy' });
  });

  it('busy outside idle: the microphone never opens (FR-UI-79)', () => {
    const h = harness(false);
    assert.deepEqual(h.arbiter.start(null), { ok: false, code: 'busy' });
    assert.deepEqual(h.pill, []);
  });

  it('5 s with ≥ 200 ms at RMS ≥ 0.01 is "heard"; the pill is told to stop; mic_test logged without names (D5)', () => {
    const h = harness();
    h.arbiter.start('usb-1');
    h.levels(HEARD_MS / LEVEL_INTERVAL_MS, HEARD_RMS);
    h.run(MIC_TEST_MS);
    assert.deepEqual(h.win.at(-1), [Channel.MicTestEnd, { testId: 't1', outcome: 'heard' }]);
    assert.deepEqual(h.pill.at(-1), [Channel.MicTestStop, { testId: 't1' }]);
    assert.deepEqual(h.logs, [['mic_test', { outcome: 'heard', custom: true }]]);
    assert.equal(h.arbiter.active(), false);
  });

  it('less than 200 ms of sound is "silent"; "Parar" decides at once', () => {
    const h = harness();
    h.arbiter.start(null);
    h.levels(HEARD_MS / LEVEL_INTERVAL_MS - 1, 0.5);
    h.levels(20, HEARD_RMS / 2);
    h.arbiter.stop('t1');
    assert.deepEqual(h.win.at(-1), [Channel.MicTestEnd, { testId: 't1', outcome: 'silent' }]);
    assert.deepEqual(h.logs, [['mic_test', { outcome: 'silent', custom: false }]]);
  });

  it('the dictation key interrupts: stop goes to the pill first (D12, RISK-082)', () => {
    const h = harness();
    h.arbiter.start(null);
    h.levels(3, 0.2);
    h.arbiter.interrupt('dictation');
    assert.deepEqual(h.pill.at(-1), [Channel.MicTestStop, { testId: 't1' }]);
    assert.deepEqual(h.win.at(-1), [Channel.MicTestEnd, { testId: 't1', outcome: 'interrupted' }]);
    // The pill's own "stopped" that follows is ignored.
    assert.equal(h.arbiter.onEnd({ testId: 't1', outcome: 'stopped' }), false);
  });

  it('the window going away ends it as "stopped": logged, nothing sent to the window', () => {
    const h = harness();
    h.arbiter.start(null);
    h.levels(3, 0.2);
    const sent = h.win.length;
    h.arbiter.interrupt('window');
    assert.equal(h.win.length, sent);
    assert.deepEqual(h.logs, [['mic_test', { outcome: 'stopped', custom: false }]]);
    assert.deepEqual(h.pill.at(-1), [Channel.MicTestStop, { testId: 't1' }]);
  });

  it('a pill silent for 2 s ends as mic_unavailable; with levels, the grace does nothing', () => {
    const h = harness();
    h.arbiter.start(null);
    h.run(MIC_TEST_GRACE_MS);
    assert.deepEqual(h.win.at(-1), [Channel.MicTestEnd, { testId: 't1', outcome: 'mic_unavailable' }]);
    const k = harness();
    k.arbiter.start(null);
    k.levels(2, 0.001);
    k.run(MIC_TEST_GRACE_MS);
    assert.equal(k.arbiter.active(), true);
  });

  it('mic_denied and mic_unavailable from the pill; denied marks the card until a test hears again (FR-UI-85)', () => {
    const h = harness();
    h.arbiter.start(null);
    assert.equal(h.arbiter.onEnd({ testId: 't1', outcome: 'mic_denied' }), true);
    assert.deepEqual(h.win.at(-1), [Channel.MicTestEnd, { testId: 't1', outcome: 'mic_denied' }]);
    assert.equal(h.arbiter.deniedByTest(), true);
    h.arbiter.start(null);
    h.levels(10, 0.1, 't2');
    h.arbiter.stop('t2');
    assert.equal(h.arbiter.deniedByTest(), false);
  });

  it('levels: old id, not finite, out of 0–1 or over 25 a second are dropped; the rest reach the window', () => {
    const h = harness();
    h.arbiter.start(null);
    for (const bad of [{ testId: 'old', level: 0.1 }, { testId: 't1', level: Number.NaN }, { testId: 't1', level: 1.5 }, { testId: 't1', level: -0.1 }, { testId: 't1', level: '0.1' }, null]) {
      assert.equal(h.arbiter.onLevel(bad), false, JSON.stringify(bad));
    }
    let accepted = 0;
    for (let i = 0; i < 40; i++) if (h.arbiter.onLevel({ testId: 't1', level: 0.1 })) accepted += 1;
    assert.equal(accepted, MAX_LEVELS_PER_SECOND);
    assert.deepEqual(h.win[0], [Channel.MicTestLevel, { testId: 't1', level: 0.1 }]);
  });

  it('an old id on stop is ignored; nothing is pending after the end', () => {
    const h = harness();
    h.arbiter.start(null);
    h.arbiter.stop('other');
    assert.equal(h.arbiter.active(), true);
    h.run(MIC_TEST_MS);
    assert.ok(h.timers.every((t) => t.cancelled || t.ms === MIC_TEST_MS));
  });
});

describe('asMicTestStopInput (§10)', () => {
  it('{ testId } of up to 64 characters and nothing else', () => {
    assert.deepEqual(asMicTestStopInput([{ testId: 't1' }]), { testId: 't1' });
    for (const bad of [[], [{}], [{ testId: '' }], [{ testId: 'x'.repeat(65) }], [{ testId: 't1', x: 1 }], [{ testId: 1 }], [{ testId: 't1' }, 1]]) {
      assert.equal(asMicTestStopInput(bad), null, JSON.stringify(bad));
    }
  });
});
