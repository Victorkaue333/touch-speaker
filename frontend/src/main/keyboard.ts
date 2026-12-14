// Bridges the global keyboard hook (uiohook-napi) to the HotkeyController. Each event is reduced to
// hotkey / escape / other right here; key codes go no further (docs/Security-Guide.md §7). In the change mode of
// the hotkey (spec microfone-e-atalho FR-UI-88) the keydowns go instead to the capture, reduced by
// keys.captureKind to a hotkey name of the platform, `escape` or `not_allowed` — still no other key identified.
import type { HotkeyController, KeyKind } from './hotkey';
import { type CaptureKind, captureKind, ESCAPE_KEYCODE } from './keys';

interface KeyEvent {
  keycode: number;
}

/** The slice of uIOhook used here, so the hook can be tested with a fake (TEST-049). */
export interface HookPort {
  on(event: 'keydown' | 'keyup', listener: (e: KeyEvent) => void): unknown;
  start(): void;
  stop(): void;
  removeAllListeners(): unknown;
}

export interface KeyboardHook {
  stop(): void;
  /** The hotkey changed on screen: from now on this code is the hotkey and the old one is "other" (FR-UI-93). */
  setHotkeyCode(code: number): void;
  /** Change mode on (`sink`) or off (`null`): while on, no key reaches the HotkeyController (FR-UI-87). */
  setCapture(sink: ((kind: CaptureKind) => void) | null): void;
}

/** The native hook, loaded on first use: a missing binary throws inside the caller's try. */
function nativeHook(): HookPort {
  // A runtime require on purpose (see startKeyboardHook); the type still comes from the package.
  const { uIOhook } = require('uiohook-napi') as typeof import('uiohook-napi');
  return uIOhook;
}

/**
 * Starts the hook. The native module is loaded here, not at import time, so a missing or broken binary
 * throws inside the caller's try and the app opens without the hotkey (keyboard_hook_unavailable, SDD §19),
 * which the main window shows (spec janela-principal FR-UI-13).
 */
export function startKeyboardHook(
  hotkeyCode: number,
  controller: HotkeyController,
  platform: NodeJS.Platform = process.platform,
  hook: HookPort = nativeHook(),
): KeyboardHook {
  let code = hotkeyCode;
  let capture: ((kind: CaptureKind) => void) | null = null;
  // The key that ended a change mode is still held: its auto-repeat and keyup must not reach the controller (the
  // current hotkey pressed in the mode would otherwise start a dictation). Dropped until its keyup.
  let heldFromCapture: number | null = null;
  let lastCaptureDown: number | null = null;

  const classify = (keycode: number): KeyKind =>
    keycode === code ? 'hotkey' : keycode === ESCAPE_KEYCODE ? 'escape' : 'other';

  hook.on('keydown', (e) => {
    if (capture) {
      lastCaptureDown = e.keycode;
      capture(captureKind(e.keycode, platform));
      return;
    }
    if (e.keycode === heldFromCapture) return;
    controller.onKeyDown(classify(e.keycode));
  });
  hook.on('keyup', (e) => {
    if (capture) {
      if (e.keycode === lastCaptureDown) lastCaptureDown = null;
      return;
    }
    if (e.keycode === heldFromCapture) {
      heldFromCapture = null;
      return;
    }
    controller.onKeyUp(classify(e.keycode));
  });
  try {
    hook.start();
  } catch (err) {
    // "Tentar de novo" calls this again (FR-PKG-15, FR-MAC-03): no listener may be left behind twice.
    hook.removeAllListeners();
    throw err;
  }

  let stopped = false;
  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      hook.removeAllListeners();
      hook.stop();
    },
    setHotkeyCode: (next) => {
      code = next;
    },
    setCapture: (sink) => {
      if (capture && !sink) heldFromCapture = lastCaptureDown;
      lastCaptureDown = null;
      capture = sink;
    },
  };
}
