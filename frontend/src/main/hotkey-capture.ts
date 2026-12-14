// The change mode of the hotkey (spec microfone-e-atalho FR-UI-87…92, 96; D6–D8, D11): opened by a click on
// "Trocar atalho", it waits up to 10 s for a key of the platform's list. Each key arrives already reduced by
// keys.captureKind to a hotkey name, `escape` or `not_allowed`; nothing here ever sees which other key it was.
// Pure (the timer is injected): main asks whether the session is idle and the hook running before `begin`.
import type { HotkeyCaptureEvent, HotkeyCaptureReason } from '../shared/ipc';
import type { CaptureKind, HotkeyName } from './keys';

export const CAPTURE_TIMEOUT_MS = 10_000;

/** How a change mode ended, for the log (`hotkey_capture`, FR-UI-96). */
export type CaptureOutcome = 'accepted' | 'same' | 'cancelled' | 'timeout' | 'blur' | 'closed';

export interface HotkeyCaptureDeps {
  /** main → window (hotkey:capture). */
  emit(event: HotkeyCaptureEvent): void;
  /** The mode ended: the hook goes back to normal; `notAllowed` is how many refused keys came, never which. */
  done(outcome: CaptureOutcome, notAllowed: number): void;
  /** Runs `fn` after `ms`; returns the cancel. Defaults to setTimeout. */
  schedule?: (fn: () => void, ms: number) => () => void;
  timeoutMs?: number;
}

/** Caps Lock and Right Alt also do something else (D7): warn, without blocking. */
export function captureWarning(hotkey: HotkeyName): 'caps_lock' | 'alt_gr' | null {
  if (hotkey === 'CapsLock') return 'caps_lock';
  return hotkey === 'RightAlt' ? 'alt_gr' : null;
}

const defaultSchedule = (fn: () => void, ms: number): (() => void) => {
  const handle = setTimeout(fn, ms);
  return () => clearTimeout(handle);
};

export class HotkeyCapture {
  private current: HotkeyName | null = null;
  private notAllowed = 0;
  private cancelTimer: (() => void) | null = null;

  constructor(private readonly deps: HotkeyCaptureDeps) {}

  active(): boolean {
    return this.current !== null;
  }

  timeoutMs(): number {
    return this.deps.timeoutMs ?? CAPTURE_TIMEOUT_MS;
  }

  /** Opens the mode; `current` is the hotkey in use (a press of it is "Essa já é a tecla de ditado"). */
  begin(current: HotkeyName): void {
    if (this.current !== null) this.finish('cancelled');
    this.current = current;
    this.notAllowed = 0;
    const schedule = this.deps.schedule ?? defaultSchedule;
    this.cancelTimer = schedule(() => this.cancel('timeout'), this.timeoutMs());
  }

  /** One keydown while the mode is open. */
  onKey(kind: CaptureKind): void {
    const current = this.current;
    if (current === null) return;
    if (kind === 'escape') {
      this.cancel('escape');
    } else if (kind === 'not_allowed') {
      // The mode goes on (FR-UI-89); the AltGr fake Left Ctrl lands here for a moment (RISK-080).
      this.notAllowed += 1;
      this.deps.emit({ outcome: 'not_allowed' });
    } else {
      const same = kind === current;
      this.finish(same ? 'same' : 'accepted');
      this.deps.emit({ outcome: 'key', hotkey: kind, same, warning: same ? null : captureWarning(kind) });
    }
  }

  /** Esc, 10 s, the window lost the focus, or it closed — or "Cancelar" (`escape` as the screen sees it). */
  cancel(reason: HotkeyCaptureReason): void {
    if (this.current === null) return;
    this.finish(reason === 'escape' ? 'cancelled' : reason);
    this.deps.emit({ outcome: 'cancelled', reason });
  }

  private finish(outcome: CaptureOutcome): void {
    this.cancelTimer?.();
    this.cancelTimer = null;
    this.current = null;
    this.deps.done(outcome, this.notAllowed);
  }
}
