// The arbiter of "Testar microfone" (spec microfone-e-atalho FR-UI-71…79, D1, D4, D5, D12): one test at a time, only
// with the session idle, at most 5 s. The microphone opens in the hidden pill (the only renderer with media
// permission, BR-015); main only gets the level (a number 0–1) and how it ended, decides heard/silent and passes
// the level on to the window. No audio ever reaches main (FR-UI-75). Pure: timers, ids and the clock are injected.
import { randomUUID } from 'node:crypto';
import {
  Channel,
  type MicTestEndPayload,
  type MicTestLevelPayload,
  type MicTestOutcome,
  type MicTestStartPayload,
  type MicTestStartResult,
} from '../shared/ipc';
import type { LogPort } from './logger';

export const MIC_TEST_MS = 5000;
/** A pill that sends no level nor end within this time ends the test as mic_unavailable (NFR degradation). */
export const MIC_TEST_GRACE_MS = 2000;
/** The pill sends a level every 50 ms (≥ 10/s, NFR-14); more than 25 in a second are dropped. */
export const LEVEL_INTERVAL_MS = 50;
export const MAX_LEVELS_PER_SECOND = 25;
/** D5: RMS ≥ 0.01 (about −40 dBFS) for ≥ 200 ms in all = "Ouvimos você". */
export const HEARD_RMS = 0.01;
export const HEARD_MS = 200;
const MAX_TEST_ID = 64;

/** How a test ended, for the log: the window outcomes plus `stopped` (window closed, hidden or left Início). */
export type MicTestLogOutcome = MicTestOutcome | 'stopped';

export interface MicTestDeps {
  /** The session is idle and not inserting (FR-UI-79). */
  isIdle(): boolean;
  toPill(channel: string, payload: unknown): void;
  toWindow(channel: string, payload: unknown): void;
  log: LogPort;
  schedule?: (fn: () => void, ms: number) => () => void;
  now?: () => number;
  newId?: () => string;
}

interface RunningTest {
  testId: string;
  custom: boolean;
  heardMs: number;
  levels: number;
  second: number;
  inSecond: number;
  cancelTimers: (() => void)[];
}

const defaultSchedule = (fn: () => void, ms: number): (() => void) => {
  const handle = setTimeout(fn, ms);
  return () => clearTimeout(handle);
};

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isTestId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_TEST_ID;

/** mic-test:stop from the window — `{ testId }` and nothing else. */
export function asMicTestStopInput(args: readonly unknown[]): { testId: string } | null {
  const [p] = args;
  if (args.length !== 1 || !isRecord(p) || Object.keys(p).length !== 1 || !isTestId(p.testId)) return null;
  return { testId: p.testId };
}

export class MicTestArbiter {
  private running: RunningTest | null = null;
  /** The last test ended with mic_denied: the card says "Sem permissão" whatever the system says (FR-UI-85). */
  private denied = false;

  constructor(private readonly deps: MicTestDeps) {}

  active(): boolean {
    return this.running !== null;
  }

  deniedByTest(): boolean {
    return this.denied;
  }

  /** "Testar microfone": refuses with busy outside idle or with a test running (FR-UI-79). */
  start(deviceId: string | null): MicTestStartResult {
    if (this.running || !this.deps.isIdle()) return { ok: false, code: 'busy' };
    const testId = (this.deps.newId ?? randomUUID)();
    const schedule = this.deps.schedule ?? defaultSchedule;
    const test: RunningTest = { testId, custom: deviceId !== null, heardMs: 0, levels: 0, second: -1, inSecond: 0, cancelTimers: [] };
    this.running = test;
    const payload: MicTestStartPayload = { testId, deviceId, durationMs: MIC_TEST_MS };
    this.deps.toPill(Channel.MicTestStart, payload);
    test.cancelTimers.push(
      schedule(() => this.finish(this.verdict()), MIC_TEST_MS),
      schedule(() => {
        if (this.running === test && test.levels === 0) this.finish('mic_unavailable');
      }, MIC_TEST_GRACE_MS),
    );
    return { ok: true, testId, durationMs: MIC_TEST_MS };
  }

  /** "Parar" (or the window left Início): heard or silent by what came so far. An old id is ignored. */
  stop(testId: string): void {
    if (this.running?.testId === testId) this.finish(this.verdict());
  }

  /** The dictation key (D12) or the window going away: ends at once, the pill's own answer is then ignored. */
  interrupt(reason: 'dictation' | 'window'): void {
    if (this.running) this.finish(reason === 'dictation' ? 'interrupted' : 'stopped');
  }

  /** mic-test:level from the pill; false = dropped (wrong id, not a finite 0–1, over 25 in a second). */
  onLevel(payload: unknown): boolean {
    const test = this.running;
    if (!test || !isRecord(payload) || payload.testId !== test.testId) return false;
    const level = payload.level;
    if (typeof level !== 'number' || !Number.isFinite(level) || level < 0 || level > 1) return false;
    const second = Math.floor((this.deps.now ?? Date.now)() / 1000);
    if (second !== test.second) {
      test.second = second;
      test.inSecond = 0;
    }
    if (++test.inSecond > MAX_LEVELS_PER_SECOND) return false;
    test.levels += 1;
    if (level >= HEARD_RMS) test.heardMs += LEVEL_INTERVAL_MS;
    const out: MicTestLevelPayload = { testId: test.testId, level };
    this.deps.toWindow(Channel.MicTestLevel, out);
    return true;
  }

  /** mic-test:end from the pill: the microphone did not open, or it stopped by itself. */
  onEnd(payload: unknown): boolean {
    const test = this.running;
    if (!test || !isRecord(payload) || payload.testId !== test.testId) return false;
    const outcome = payload.outcome;
    if (outcome === 'mic_denied' || outcome === 'mic_unavailable') this.finish(outcome);
    else if (outcome === 'stopped') this.finish(this.verdict());
    else return false;
    return true;
  }

  private verdict(): 'heard' | 'silent' {
    return (this.running?.heardMs ?? 0) >= HEARD_MS ? 'heard' : 'silent';
  }

  /** Every end tells the pill to stop (NFR-15), logs mic_test and, unless the window went away, tells it. */
  private finish(outcome: MicTestLogOutcome): void {
    const test = this.running;
    if (!test) return;
    this.running = null;
    for (const cancel of test.cancelTimers) cancel();
    this.deps.toPill(Channel.MicTestStop, { testId: test.testId });
    if (outcome === 'mic_denied') this.denied = true;
    else if (outcome === 'heard' || outcome === 'silent') this.denied = false;
    this.deps.log.info('mic_test', { outcome, custom: test.custom });
    if (outcome !== 'stopped') {
      const end: MicTestEndPayload = { testId: test.testId, outcome };
      this.deps.toWindow(Channel.MicTestEnd, end);
    }
  }
}
