import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_HOTKEY_TIMING, HotkeyController, type HotkeyHost, type KeyKind, type SessionPhase } from '../main/hotkey';
import { type HookPort, startKeyboardHook } from '../main/keyboard';
import { type CaptureKind, ESCAPE_KEYCODE, HOTKEY_CODES } from '../main/keys';

// TEST-049 — spec docs/spec/features/microfone-e-atalho.md §14 (FR-UI-87, 88, 93; NFR-17; RISK-083).

type Listener = (e: { keycode: number }) => void;

class FakeHook implements HookPort {
  readonly listeners: Record<'keydown' | 'keyup', Listener[]> = { keydown: [], keyup: [] };
  started = 0;
  on(event: 'keydown' | 'keyup', listener: Listener) {
    this.listeners[event].push(listener);
    return this;
  }
  start() {
    this.started += 1;
  }
  stop() {}
  removeAllListeners() {
    this.listeners.keydown = [];
    this.listeners.keyup = [];
    return this;
  }
  down(keycode: number) {
    for (const l of this.listeners.keydown) l({ keycode });
  }
  up(keycode: number) {
    for (const l of this.listeners.keyup) l({ keycode });
  }
}

/** A controller that only records the kinds it got. */
class Recorder extends HotkeyController {
  readonly seen: string[] = [];
  constructor(host: HotkeyHost) {
    super(host, { holdThresholdMs: 500, ...DEFAULT_HOTKEY_TIMING, now: () => 0 });
  }
  override onKeyDown(kind: KeyKind): void {
    this.seen.push(`down:${kind}`);
  }
  override onKeyUp(kind: KeyKind): void {
    this.seen.push(`up:${kind}`);
  }
}

const idleHost: HotkeyHost = {
  phase: (): SessionPhase => 'idle',
  isInserting: () => false,
  start() {},
  stop() {},
  cancel() {},
  switchToHandsFree() {},
};

const SPACE = 57;

describe('startKeyboardHook with a fake hook (TEST-049)', () => {
  it('outside the change mode: hotkey / escape / other, as before', () => {
    const hook = new FakeHook();
    const controller = new Recorder(idleHost);
    startKeyboardHook(HOTKEY_CODES.RightCtrl, controller, 'win32', hook);
    assert.equal(hook.started, 1);
    hook.down(HOTKEY_CODES.RightCtrl);
    hook.up(HOTKEY_CODES.RightCtrl);
    hook.down(ESCAPE_KEYCODE);
    hook.down(SPACE);
    assert.deepEqual(controller.seen, ['down:hotkey', 'up:hotkey', 'down:escape', 'down:other']);
  });

  it('in the change mode nothing reaches the controller; the capture gets only the reduced kind', () => {
    const hook = new FakeHook();
    const controller = new Recorder(idleHost);
    const keyboard = startKeyboardHook(HOTKEY_CODES.RightCtrl, controller, 'win32', hook);
    const kinds: CaptureKind[] = [];
    keyboard.setCapture((kind) => kinds.push(kind));
    hook.down(SPACE);
    hook.up(SPACE);
    hook.down(HOTKEY_CODES.RightCtrl);
    hook.down(HOTKEY_CODES.RightShift);
    hook.down(ESCAPE_KEYCODE);
    assert.deepEqual(controller.seen, []);
    assert.deepEqual(kinds, ['not_allowed', 'RightCtrl', 'RightShift', 'escape']);
  });

  it('the key that ended the mode is swallowed until its keyup (auto-repeat of the hotkey never dictates)', () => {
    const hook = new FakeHook();
    const controller = new Recorder(idleHost);
    const keyboard = startKeyboardHook(HOTKEY_CODES.RightCtrl, controller, 'win32', hook);
    keyboard.setCapture(() => keyboard.setCapture(null)); // the capture ends on the first key, like HotkeyCapture
    hook.down(HOTKEY_CODES.RightCtrl);
    hook.down(HOTKEY_CODES.RightCtrl); // auto-repeat
    hook.up(HOTKEY_CODES.RightCtrl);
    assert.deepEqual(controller.seen, []);
    hook.down(HOTKEY_CODES.RightCtrl);
    assert.deepEqual(controller.seen, ['down:hotkey']);
  });

  it('a key released during the mode is not swallowed afterwards', () => {
    const hook = new FakeHook();
    const controller = new Recorder(idleHost);
    const keyboard = startKeyboardHook(HOTKEY_CODES.RightCtrl, controller, 'win32', hook);
    keyboard.setCapture(() => {});
    hook.down(HOTKEY_CODES.RightCtrl);
    hook.up(HOTKEY_CODES.RightCtrl);
    keyboard.setCapture(null); // e.g. the 10 s ran out
    hook.down(HOTKEY_CODES.RightCtrl);
    assert.deepEqual(controller.seen, ['down:hotkey']);
  });

  it('setHotkeyCode: the new key is the hotkey and the old one is "other", without restarting (NFR-17)', () => {
    const hook = new FakeHook();
    const controller = new Recorder(idleHost);
    const keyboard = startKeyboardHook(HOTKEY_CODES.RightCtrl, controller, 'win32', hook);
    keyboard.setHotkeyCode(HOTKEY_CODES.RightShift);
    hook.down(HOTKEY_CODES.RightShift);
    hook.down(HOTKEY_CODES.RightCtrl);
    assert.deepEqual(controller.seen, ['down:hotkey', 'down:other']);
  });

  it('a hook that does not start leaves no listener behind', () => {
    const hook = new FakeHook();
    hook.start = () => {
      throw new Error('no hook');
    };
    assert.throws(() => startKeyboardHook(HOTKEY_CODES.RightCtrl, new Recorder(idleHost), 'win32', hook));
    assert.equal(hook.listeners.keydown.length + hook.listeners.keyup.length, 0);
  });
});

describe('HotkeyController.reset (RISK-083)', () => {
  it('forgets a held press and a queued one', () => {
    let phase: SessionPhase = 'busy';
    const calls: string[] = [];
    const host: HotkeyHost = {
      phase: () => phase,
      isInserting: () => false,
      start: () => calls.push('start'),
      stop: () => calls.push('stop'),
      cancel: () => calls.push('cancel'),
      switchToHandsFree: () => calls.push('handsfree'),
    };
    const controller = new HotkeyController(host, { holdThresholdMs: 500, ...DEFAULT_HOTKEY_TIMING, now: () => 0 });
    controller.onKeyDown('hotkey'); // queued while busy
    assert.equal(controller.isHotkeyDown(), true);
    controller.reset();
    assert.equal(controller.isHotkeyDown(), false);
    phase = 'idle';
    controller.onSessionUpdate();
    assert.deepEqual(calls, []);
  });
});
