import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CAPTURE_TIMEOUT_MS, type CaptureOutcome, captureWarning, HotkeyCapture } from '../main/hotkey-capture';
import { captureKind, ESCAPE_KEYCODE, HOTKEY_CODES, type HotkeyName, hotkeysFor } from '../main/keys';
import type { HotkeyCaptureEvent } from '../shared/ipc';

// TEST-048 — spec docs/spec/features/microfone-e-atalho.md §14 (FR-UI-88…92, 96; D6–D8, D11; NFR-18).

describe('captureKind (FR-UI-88, BR-007 revised)', () => {
  for (const platform of ['win32', 'darwin'] as const) {
    it(`on ${platform}, every code 0–65535 is a hotkey of the list, escape, or not_allowed`, () => {
      const list = new Set<string>(hotkeysFor(platform));
      const named = new Map<number, string>();
      for (let code = 0; code <= 65_535; code++) {
        const kind = captureKind(code, platform);
        if (kind === 'not_allowed') continue;
        if (kind === 'escape') {
          assert.equal(code, ESCAPE_KEYCODE);
          continue;
        }
        assert.ok(list.has(kind), `${code} → ${kind}`);
        assert.equal(HOTKEY_CODES[kind], code);
        named.set(code, kind);
      }
      // Exactly the keys of the list are named, nothing else (Space, letters, digits: not_allowed).
      assert.equal(named.size, list.size);
    });
  }

  it('Right Command only on macOS; on a PC its code is the right Windows key, not accepted', () => {
    assert.equal(captureKind(HOTKEY_CODES.RightMeta, 'darwin'), 'RightMeta');
    assert.equal(captureKind(HOTKEY_CODES.RightMeta, 'win32'), 'not_allowed');
    assert.equal(captureKind(57, 'win32'), 'not_allowed'); // Space
    assert.equal(captureKind(30, 'win32'), 'not_allowed'); // A
  });
});

function harness() {
  const events: HotkeyCaptureEvent[] = [];
  const ends: [CaptureOutcome, number][] = [];
  let timer: { fn: () => void; ms: number; cancelled: boolean } | null = null;
  const capture = new HotkeyCapture({
    emit: (e) => events.push(e),
    done: (outcome, notAllowed) => ends.push([outcome, notAllowed]),
    schedule: (fn, ms) => {
      const t = { fn, ms, cancelled: false };
      timer = t;
      return () => {
        t.cancelled = true;
      };
    },
  });
  const fire = () => {
    const t = timer;
    if (t && !t.cancelled) t.fn();
  };
  return { capture, events, ends, fire, timer: () => timer };
}

describe('HotkeyCapture (FR-UI-89…92, 96)', () => {
  it('a key of the list ends the mode with it; "not allowed" keys only count, never named', () => {
    const h = harness();
    h.capture.begin('RightCtrl');
    assert.equal(h.capture.active(), true);
    h.capture.onKey('not_allowed');
    h.capture.onKey('not_allowed');
    assert.equal(h.capture.active(), true);
    h.capture.onKey('RightShift');
    assert.equal(h.capture.active(), false);
    assert.deepEqual(h.events, [
      { outcome: 'not_allowed' },
      { outcome: 'not_allowed' },
      { outcome: 'key', hotkey: 'RightShift', same: false, warning: null },
    ]);
    assert.deepEqual(h.ends, [['accepted', 2]]);
    assert.equal(h.timer()?.cancelled, true);
  });

  it('the hotkey in use is "same", without a warning', () => {
    const h = harness();
    h.capture.begin('CapsLock');
    h.capture.onKey('CapsLock');
    assert.deepEqual(h.events, [{ outcome: 'key', hotkey: 'CapsLock', same: true, warning: null }]);
    assert.deepEqual(h.ends, [['same', 0]]);
  });

  it('Caps Lock and Right Alt carry their warning (D7)', () => {
    assert.equal(captureWarning('CapsLock'), 'caps_lock');
    assert.equal(captureWarning('RightAlt'), 'alt_gr');
    for (const name of ['RightCtrl', 'RightShift', 'F13', 'RightMeta'] as HotkeyName[]) assert.equal(captureWarning(name), null);
    const h = harness();
    h.capture.begin('RightCtrl');
    h.capture.onKey('RightAlt');
    assert.deepEqual(h.events, [{ outcome: 'key', hotkey: 'RightAlt', same: false, warning: 'alt_gr' }]);
  });

  it('Esc, 10 s, blur and close cancel without a key (D11, NFR-18)', () => {
    const esc = harness();
    esc.capture.begin('RightCtrl');
    esc.capture.onKey('escape');
    assert.deepEqual(esc.events, [{ outcome: 'cancelled', reason: 'escape' }]);
    assert.deepEqual(esc.ends, [['cancelled', 0]]);

    const timeout = harness();
    timeout.capture.begin('RightCtrl');
    assert.equal(timeout.timer()?.ms, CAPTURE_TIMEOUT_MS);
    assert.equal(CAPTURE_TIMEOUT_MS, 10_000);
    timeout.fire();
    assert.deepEqual(timeout.events, [{ outcome: 'cancelled', reason: 'timeout' }]);
    assert.deepEqual(timeout.ends, [['timeout', 0]]);

    for (const reason of ['blur', 'closed'] as const) {
      const h = harness();
      h.capture.begin('RightCtrl');
      h.capture.onKey('not_allowed');
      h.capture.cancel(reason);
      assert.deepEqual(h.events.at(-1), { outcome: 'cancelled', reason });
      assert.deepEqual(h.ends, [[reason, 1]]);
      assert.equal(h.capture.active(), false);
    }
  });

  it('nothing happens outside the mode; a late timer after a key does nothing', () => {
    const h = harness();
    h.capture.onKey('RightShift');
    h.capture.cancel('blur');
    assert.deepEqual(h.events, []);
    h.capture.begin('RightCtrl');
    h.capture.onKey('F13');
    h.fire();
    assert.equal(h.events.length, 1);
    assert.deepEqual(h.ends, [['accepted', 0]]);
  });
});
