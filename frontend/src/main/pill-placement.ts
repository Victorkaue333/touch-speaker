// Where the pill appears (docs/DESIGN.md §6). Pure — no `electron` — so `node:test` covers it; pill-window.ts
// feeds it the work areas read from Electron's `screen`.

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Room around the pill (at most 400 × ~48 px, two lines) for --ts-shadow-float: 24 px of blur, 8 px down.
export const PILL_WIDTH = 460;
export const PILL_HEIGHT = 120;
// The pill's centre sits 60 px from the edge of the work area (as with the old 72 px window, 24 px away).
const PILL_CENTER_FROM_EDGE = 60;

export interface PillDisplays {
  /** Work area of the display of the app in focus (Windows); null when unknown. May throw. */
  foregroundArea(): Rect | null;
  /** Work area of the display under the mouse: the fallback, and the rule on macOS. */
  cursorArea(): Rect;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(value, max));
}

/** The pill's window bounds: centred on the chosen display, 60 px from its edge, always inside its work area. */
export function pillBounds(displays: PillDisplays, position: 'bottom-center' | 'top-center'): Rect {
  let area: Rect | null = null;
  try {
    area = displays.foregroundArea();
  } catch {
    // The foreground lookup failed (native call): the cursor display still shows the pill.
  }
  area ??= displays.cursorArea();
  const x = Math.round(area.x + (area.width - PILL_WIDTH) / 2);
  const y = Math.round(
    position === 'top-center'
      ? area.y + PILL_CENTER_FROM_EDGE - PILL_HEIGHT / 2
      : area.y + area.height - PILL_CENTER_FROM_EDGE - PILL_HEIGHT / 2,
  );
  return {
    x: clamp(x, area.x, area.x + area.width - PILL_WIDTH),
    y: clamp(y, area.y, area.y + area.height - PILL_HEIGHT),
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
  };
}
