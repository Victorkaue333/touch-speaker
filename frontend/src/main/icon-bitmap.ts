// Tray and window icon pixels, from the mascot grids of mascot.ts (docs/DESIGN.md §6.2, §14). No image assets from
// anyone else. No `electron` import, so icon.test.ts can check the pixels.
import { TRAY_COLORS, type TaskbarTheme } from '../shared/palette';
import { appIconRgba, gridRgba, MASCOT_16, MASCOT_COLORS, monoGrid } from './mascot';

/**
 * The 16 px mascot at `size` px (16, 24 or 32: nearest neighbour, so the pixel art stays crisp) as BGRA with
 * premultiplied alpha. The rays ('R', top-right corner) are the recording mark: drawn only while recording.
 */
function trayBitmap(size: number, recording: boolean, colors: Readonly<Record<string, string>>, grid: readonly string[]): Buffer {
  const art = recording ? grid : grid.map((row) => row.replace(/R/g, '.'));
  const rgba = gridRgba(art, 1, colors);
  const pixels = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const s = (Math.floor((py * 16) / size) * 16 + Math.floor((px * 16) / size)) * 4;
      writeBgraPremultiplied(pixels, (py * size + px) * 4, rgba, s);
    }
  }
  return pixels;
}

/** Copies one straight RGBA pixel as premultiplied BGRA (what `nativeImage.createFromBitmap` takes). */
function writeBgraPremultiplied(to: Buffer, o: number, rgba: Uint8Array, s: number): void {
  const a = (rgba[s + 3] ?? 0) / 255;
  to[o] = Math.round((rgba[s + 2] ?? 0) * a);
  to[o + 1] = Math.round((rgba[s + 1] ?? 0) * a);
  to[o + 2] = Math.round((rgba[s] ?? 0) * a);
  to[o + 3] = rgba[s + 3] ?? 0;
}

/**
 * The Windows tray icon: the mascot in its own colours — the white face and the graphite outline read on a dark
 * bar and on a light one — and, while recording, the rays in the recording colour of the taskbar theme (spec
 * design-system D5): `TRAY_COLORS[theme].dot`.
 */
export function renderTrayBitmap(size: number, recording: boolean, theme: TaskbarTheme): Buffer {
  return trayBitmap(size, recording, { ...MASCOT_COLORS, R: TRAY_COLORS[theme].dot }, MASCOT_16);
}

/**
 * The macOS menu bar variant (spec distribuicao-windows-macos FR-MAC-09, D11): a template image — black with
 * alpha, which the system paints for the light or dark menu bar: the mascot's line art. Only the shape carries
 * meaning, so "recording" is the same drawing plus the rays (cor nunca é o único sinal — DESIGN §13).
 */
export function renderTemplateTrayBitmap(size: number, recording: boolean): Buffer {
  return trayBitmap(size, recording, { K: '#000000', R: '#000000' }, monoGrid(MASCOT_16));
}

/** The app icon (graphite square and mascot, as in build/icon.ico) at `size` px, as premultiplied BGRA. */
export function renderAppIconBitmap(size: number): Buffer {
  const rgba = appIconRgba(size);
  const pixels = Buffer.alloc(size * size * 4);
  for (let o = 0; o < pixels.length; o += 4) writeBgraPremultiplied(pixels, o, rgba, o);
  return pixels;
}
