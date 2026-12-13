import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';

// Spec ditado-por-voz §4.7 (revision of 13/dez/2026): the pill's voice detection that ends hands-free by itself.
// pill.ts is a classic script (no exports), so the test cuts the two functions out of the compiled pill.js
// (`npm test` builds first), like renderer-source.ts does for the main window.

interface VoiceActivity {
  floor: number;
  run: number;
  heard: boolean;
  maybeHeard: boolean;
  lastVoiceMs: number | null;
  lastSoundMs: number | null;
}
type AutoStop = 'silence' | 'nothing_heard' | null;

function pillFunctions() {
  const js = readFileSync(path.join(__dirname, '..', 'renderer', 'pill.js'), 'utf8');
  const cut = (name: string) => {
    const found = new RegExp(`^function ${name}\\([\\s\\S]*?^\\}`, 'm').exec(js);
    if (!found) throw new Error(`function ${name} not found in pill.js`);
    return found[0];
  };
  return new Function(`${cut('newVoiceActivity')}\n${cut('stepVoiceActivity')}\nreturn { newVoiceActivity, stepVoiceActivity };`)() as {
    newVoiceActivity: () => VoiceActivity;
    stepVoiceActivity: (v: VoiceActivity, rms: number, atMs: number, handsFree: boolean) => AutoStop;
  };
}
const { newVoiceActivity, stepVoiceActivity } = pillFunctions();

const TICK_MS = 33;
const ROOM = 0.002; // quiet room after noise suppression
const VOICE = 0.05;

/** Plays [rms, durationMs] pieces at the meter's pace; stops at the first auto-stop. */
function play(pieces: [number | ((atMs: number) => number), number][], handsFree = true) {
  const v = newVoiceActivity();
  let atMs = 0;
  for (const [level, durationMs] of pieces) {
    const end = atMs + durationMs;
    for (; atMs < end; atMs += TICK_MS) {
      const rms = typeof level === 'number' ? level : level(atMs);
      const action = stepVoiceActivity(v, rms, atMs, handsFree);
      if (action) return { action, atMs, v };
    }
  }
  return { action: null as AutoStop, atMs, v };
}

/** Speech with the dips between syllables: 100 ms loud, 66 ms quieter. */
const syllables = (atMs: number) => (atMs % 166 < 100 ? VOICE : 0.006);

describe('stepVoiceActivity (spec ditado-por-voz §4.7)', () => {
  it('hands-free: speech then 2.5 s of silence ends with "silence"', () => {
    const r = play([[ROOM, 600], [VOICE, 2000], [ROOM, 10_000]]);
    assert.equal(r.action, 'silence');
    const lastVoice = r.v.lastVoiceMs ?? 0;
    assert.ok(lastVoice >= 2500 && lastVoice < 2600 + TICK_MS, `last voice ${lastVoice}`);
    assert.ok(r.atMs - lastVoice >= 2500 && r.atMs - lastVoice < 2500 + TICK_MS, `stopped at ${r.atMs}`);
  });

  it('hands-free: no speech at all ends with "nothing_heard" at 8 s', () => {
    const r = play([[ROOM, 20_000]]);
    assert.equal(r.action, 'nothing_heard');
    assert.ok(r.atMs >= 8000 && r.atMs < 8000 + TICK_MS);
  });

  it('a pause of 2 s between sentences does not end it', () => {
    const r = play([[ROOM, 600], [VOICE, 1000], [ROOM, 2000], [VOICE, 1000], [ROOM, 1000]]);
    assert.equal(r.action, null);
    assert.equal(r.v.heard, true);
  });

  it('hold-to-talk never ends by itself, but still tracks the last voice', () => {
    const r = play([[ROOM, 600], [VOICE, 2000], [ROOM, 20_000]], false);
    assert.equal(r.action, null);
    assert.equal(r.v.heard, true);
    assert.ok((r.v.lastVoiceMs ?? 0) >= 2500 && (r.v.lastVoiceMs ?? 0) < 2600 + TICK_MS);
  });

  it('a click (one loud reading) is not speech', () => {
    const r = play([[ROOM, 1000], [0.4, TICK_MS], [ROOM, 10_000]]);
    assert.equal(r.action, 'nothing_heard');
    assert.equal(r.v.heard, false);
  });

  it('speech from the first instant (RISK-011) is heard once its syllable dips teach the floor', () => {
    const r = play([[syllables, 1500], [ROOM, 10_000]]);
    assert.equal(r.action, 'silence');
    assert.equal(r.v.heard, true);
  });

  it('the threshold follows the room: speech over a loud fan is heard and its end detected', () => {
    const fan = 0.02;
    const r = play([[fan, 600], [0.1, 1500], [fan, 10_000]]);
    assert.equal(r.action, 'silence');
  });

  it('a fan alone, even loud, is not speech', () => {
    const r = play([[0.02, 10_000]]);
    assert.equal(r.action, 'nothing_heard');
  });

  it('the zeros of a microphone still opening do not become the floor', () => {
    const r = play([[0, 150], [ROOM, 600], [ROOM * 1.5, 9000]]);
    assert.ok(Math.abs(r.v.floor - ROOM) < 1e-9, `floor ${r.v.floor}`);
    assert.equal(r.action, 'nothing_heard');
  });

  it('soft speech over a loud fan (2.5 × the room) never ends in "nothing_heard", which would throw it away', () => {
    const r = play([[0.02, 600], [0.05, 12_000]]);
    assert.equal(r.action, null);
    assert.equal(r.v.heard, false);
    assert.equal(r.v.maybeHeard, true);
  });

  it('a word only inside the calibration still counts as the last sound', () => {
    const r = play([[VOICE, 200], [ROOM, 2000]], false);
    assert.equal(r.v.lastSoundMs, 300);
  });

  it('the last sound (lower bar) is never earlier than the last voice', () => {
    const r = play([[ROOM, 600], [VOICE, 1000], [ROOM * 2.5, 300], [ROOM, 5000]], false);
    assert.ok((r.v.lastSoundMs ?? 0) > (r.v.lastVoiceMs ?? 0));
  });

  it('constant noise above 3 × the floor counts as speech: it keeps listening (safe side)', () => {
    const r = play([[ROOM, 600], [ROOM * 4, 20_000]]);
    assert.equal(r.action, null);
  });
});
