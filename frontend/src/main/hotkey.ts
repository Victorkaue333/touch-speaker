// Turns raw key events into dictation commands (spec ditado-por-voz §4.1).
// Only three kinds of key are distinguished: the dictation key, Escape, and "something else".
// Which other key was pressed is never known here (docs/Security-Guide.md §7).

export type KeyKind = 'hotkey' | 'escape' | 'other';

/** What the session looks like from the keyboard's point of view. */
export type SessionPhase = 'idle' | 'recording' | 'busy';

export interface HotkeyHost {
  phase(): SessionPhase;
  isInserting(): boolean;
  start(): void;
  stop(): void;
  cancel(reason: 'escape' | 'shortcut'): void;
  switchToHandsFree(): void;
}

export interface HotkeyOptions {
  /** Held at least this long = hold-to-talk; shorter = hands-free toggle. */
  holdThresholdMs: number;
  /** Another key within this window after pressing the dictation key = it was a shortcut, not dictation. */
  shortcutWindowMs: number;
  /**
   * A keydown arriving later than this after the previous one is a new press, even without a keyup
   * in between (keyups can be lost, e.g. while an elevated window has focus). Must exceed the
   * keyboard auto-repeat delay (up to ~1 s in Windows settings).
   */
  repeatGapMs: number;
  now: () => number;
}

export const DEFAULT_HOTKEY_TIMING = { shortcutWindowMs: 1000, repeatGapMs: 1500 } as const;

export class HotkeyController {
  private down = false;
  private downAt = 0;
  private lastDownEventAt = 0;
  private startedByThisPress = false;
  /** A press made while the session was busy (transcribing/inserting): it starts a dictation once idle. */
  private queued = false;

  constructor(
    private readonly host: HotkeyHost,
    private readonly opts: HotkeyOptions,
  ) {}

  isHotkeyDown(): boolean {
    return this.down;
  }

  /**
   * Forgets any press: called when the change mode opens and when another key becomes the hotkey (spec
   * microfone-e-atalho RISK-083), both only with the session idle.
   */
  reset(): void {
    this.down = false;
    this.queued = false;
    this.startedByThisPress = false;
  }

  onKeyDown(kind: KeyKind): void {
    if (this.host.isInserting()) return;
    const now = this.opts.now();

    if (kind === 'hotkey') {
      const isAutoRepeat = this.down && now - this.lastDownEventAt < this.opts.repeatGapMs;
      this.lastDownEventAt = now;
      if (isAutoRepeat) return;

      this.down = true;
      this.downAt = now;
      this.startedByThisPress = false;
      const phase = this.host.phase();
      if (phase === 'idle') {
        this.startedByThisPress = true;
        this.host.start();
      } else if (phase === 'recording') {
        this.host.stop();
      } else {
        // Busy: remember the press instead of dropping it (spec ditado-por-voz §4.1, revision of 10/dez/2026).
        this.queued = true;
      }
      return;
    }

    if (kind === 'escape') {
      this.queued = false;
      if (this.host.phase() === 'recording') {
        this.startedByThisPress = false;
        this.host.cancel('escape');
      }
      return;
    }

    // Another key soon after a queued press: it was a shortcut (e.g. Right Ctrl + C), not a dictation.
    if (this.queued && this.down && now - this.downAt < this.opts.shortcutWindowMs) this.queued = false;

    if (
      this.down &&
      this.startedByThisPress &&
      this.host.phase() === 'recording' &&
      now - this.downAt < this.opts.shortcutWindowMs
    ) {
      this.startedByThisPress = false;
      this.host.cancel('shortcut');
    }
  }

  onKeyUp(kind: KeyKind): void {
    if (kind !== 'hotkey') return;
    const wasDown = this.down;
    const startedByThisPress = this.startedByThisPress;
    this.down = false;
    this.startedByThisPress = false;
    if (!wasDown || !startedByThisPress || this.host.isInserting()) return;
    if (this.host.phase() !== 'recording') return;

    const heldMs = this.opts.now() - this.downAt;
    if (heldMs >= this.opts.holdThresholdMs) this.host.stop();
    else this.host.switchToHandsFree();
  }

  /**
   * Called after every change of the session; starts the queued press once the session is idle again. Key
   * still down: the press behaves as if made now, timed from the real press (release ≥ threshold → stop,
   * shorter → hands-free). Key already released: it was a tap, so hands-free.
   */
  onSessionUpdate(): void {
    if (!this.queued || this.host.phase() !== 'idle' || this.host.isInserting()) return;
    this.queued = false;
    this.host.start();
    if (this.down) this.startedByThisPress = true;
    else this.host.switchToHandsFree();
  }
}
