// The floating status pill (docs/DESIGN.md §6). It never takes focus or mouse input, and it is the only
// renderer allowed to record: getUserMedia only exists in a renderer, and the microphone permission goes to
// the pill alone (the main window of spec janela-principal never gets it).
import { BrowserWindow, screen } from 'electron';
import * as path from 'node:path';
import { Channel, type PillState } from '../shared/ipc';
import { PILL_HEIGHT, PILL_HEIGHT_CAPTION, PILL_WIDTH, pillBounds, type Rect } from './pill-placement';

const HIDE_AFTER_FADE_MS = 200;

export class PillWindow {
  readonly win: BrowserWindow;
  private hideTimer: NodeJS.Timeout | null = null;
  private readonly height: number;

  /**
   * `overFullScreen` (macOS — spec distribuicao-windows-macos FR-MAC-13): the pill is an NSPanel that also shows
   * on every Space and over full-screen apps, still without focus. To be confirmed on a real Mac (T4).
   * `foregroundWindowRect` (Windows only): the rect, in physical screen pixels, of the window in
   * focus, or null. Absent (macOS) or null → the pill goes to the display under the mouse.
   * `liveCaption` (spec legenda-ao-vivo FR-DICT-54): a taller window, with room for two caption lines.
   */
  constructor(
    distDir: string,
    private readonly position: 'bottom-center' | 'top-center',
    allowDevTools: boolean,
    overFullScreen = false,
    private readonly foregroundWindowRect: (() => Rect | null) | null = null,
    liveCaption = false,
  ) {
    this.height = liveCaption ? PILL_HEIGHT_CAPTION : PILL_HEIGHT;
    this.win = new BrowserWindow({
      ...(overFullScreen ? { type: 'panel' } : {}),
      width: PILL_WIDTH,
      height: this.height,
      show: false,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      skipTaskbar: true,
      focusable: false,
      alwaysOnTop: true,
      webPreferences: {
        preload: path.join(distDir, 'preload', 'pill.js'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
        spellcheck: false,
        devTools: allowDevTools,
      },
    });
    this.win.setAlwaysOnTop(true, 'screen-saver');
    if (overFullScreen) this.win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.win.setIgnoreMouseEvents(true);
    this.win.setMenu(null);
  }

  load(distDir: string): Promise<void> {
    return this.win.loadFile(path.join(distDir, 'renderer', 'pill.html'));
  }

  get webContents(): Electron.WebContents {
    return this.win.webContents;
  }

  send(channel: string, payload: unknown): void {
    if (!this.win.isDestroyed()) this.win.webContents.send(channel, payload);
  }

  setState(state: PillState): void {
    this.send(Channel.PillState, state);
    if (this.hideTimer) {
      clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
    if (state.state === 'hidden') {
      this.hideTimer = setTimeout(() => {
        if (!this.win.isDestroyed()) this.win.hide();
      }, HIDE_AFTER_FADE_MS);
      return;
    }
    if (!this.win.isVisible()) {
      this.place();
      this.win.showInactive();
    }
    // Hardening: a topmost window raised while the pill was hidden could cover it, so put it back on top at
    // every state. The window stays focusable: false, so this never takes the focus.
    this.win.setAlwaysOnTop(true, 'screen-saver');
  }

  /** On the display of the app the person is typing in (Windows), else the one under the mouse. */
  private place(): void {
    const foreground = this.foregroundWindowRect;
    const bounds = pillBounds(
      {
        foregroundArea: () => {
          const rect = foreground?.();
          // screenToDipRect exists on Windows only, which is the only place `foreground` is given.
          return rect ? screen.getDisplayMatching(screen.screenToDipRect(null, rect)).workArea : null;
        },
        cursorArea: () => screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea,
      },
      this.position,
      this.height,
    );
    this.win.setBounds(bounds);
  }
}
