import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderAppIconBitmap, renderTrayBitmap } from '../main/icon-bitmap';
import { appIconRgba, MASCOT_16, MASCOT_COLORS, MASCOT_STATES, mascotGrid, monoGrid } from '../main/mascot';
import { contrastRatio, GRAPHIC_MIN_CONTRAST } from '../shared/contrast';
import { TRAY_COLORS, type TaskbarTheme } from '../shared/palette';

// Spec docs/spec/features/design-system.md — §14 crit. 14 and 15 (FR-DS-14, FR-DS-15), decision D5; the mascot
// of docs/DESIGN.md §6.2 and §14 (Victor, 14/dez/2026).
const SIZES = [16, 24, 32]; // 100%, 150% and 200% (icon.ts)
const WHITE = '#FFFFFF';
const BLACK = '#000000';
const OUTLINE = '#28292B';

/** Expected recording colours, written out here so the test does not just repeat TRAY_COLORS. */
const EXPECTED: Record<TaskbarTheme, string> = {
  dark: '#D78B30', // Apricot
  light: '#BB7624', // darker Apricot
  unknown: '#BB7624',
};
const THEMES = Object.keys(EXPECTED) as TaskbarTheme[];

/** Colour of the pixel under unit coordinates (x, y), un-premultiplied, as #RRGGBB plus alpha. */
function pixelAt(bitmap: Buffer, size: number, x: number, y: number): { hex: string; alpha: number } {
  const o = (Math.floor(y * size) * size + Math.floor(x * size)) * 4;
  const [b = 0, g = 0, r = 0, a = 0] = bitmap.subarray(o, o + 4);
  const hex = (v: number) => Math.round(a === 0 ? 0 : (v * 255) / a).toString(16).padStart(2, '0');
  return { hex: `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase(), alpha: a };
}

/** Centre of a cell of the 16 px grid, in unit coordinates. */
const cell = (x: number, y: number) => ({ x: (x + 0.5) / 16, y: (y + 0.5) / 16 });
const RAY = cell(14, 3); // one of the rays, top-right corner
const FACE = cell(6, 5); // the white face
const EDGE = cell(5, 15); // the bottom outline

describe('mascot grids (docs/DESIGN.md §14)', () => {
  it('every state is a 32×32 grid of known colours, and the states differ', () => {
    const seen = new Set<string>();
    for (const state of MASCOT_STATES) {
      const grid = mascotGrid(state);
      assert.equal(grid.length, 32, state);
      for (const row of grid) {
        assert.equal(row.length, 32, `${state}: ${row}`);
        for (const ch of row) assert.ok(ch === '.' || MASCOT_COLORS[ch], `${state}: unknown "${ch}"`);
      }
      seen.add(grid.join('\n'));
    }
    assert.equal(seen.size, MASCOT_STATES.length);
  });

  it('the 16 px grid is 16×16, and the rays sit where the tray test looks', () => {
    assert.equal(MASCOT_16.length, 16);
    for (const row of MASCOT_16) assert.equal(row.length, 16);
    assert.equal(MASCOT_16[3]?.[14], 'R');
  });

  it('the monochrome line art keeps only the outline, the features and the rays', () => {
    const mono = monoGrid(MASCOT_16).join('');
    assert.match(mono, /^[.KR]+$/);
    assert.ok(mono.includes('K'));
  });

  it('the app icon has the graphite square from 20 px up and the mascot alone at 16 px', () => {
    const at = (rgba: Uint8Array, size: number, x: number, y: number) => [...rgba.subarray((y * size + x) * 4, (y * size + x) * 4 + 4)];
    assert.deepEqual(at(appIconRgba(256), 256, 128, 4), [0x28, 0x29, 0x2b, 255]); // top edge of the square
    assert.equal(at(appIconRgba(256), 256, 0, 0)[3], 0); // rounded corner
    assert.equal(at(appIconRgba(16), 16, 0, 0)[3], 0); // no square
    assert.equal(renderAppIconBitmap(48).length, 48 * 48 * 4);
  });
});

describe('tray icon pixels (FR-DS-14, FR-DS-15)', () => {
  for (const theme of THEMES) {
    for (const size of SIZES) {
      it(`${theme} taskbar, ${size} px: the mascot in its colours, rays in ${EXPECTED[theme]} only while recording`, () => {
        const recording = renderTrayBitmap(size, true, theme);
        assert.deepEqual(pixelAt(recording, size, RAY.x, RAY.y), { hex: EXPECTED[theme], alpha: 255 });
        assert.deepEqual(pixelAt(recording, size, FACE.x, FACE.y), { hex: WHITE, alpha: 255 });
        assert.deepEqual(pixelAt(recording, size, EDGE.x, EDGE.y), { hex: OUTLINE, alpha: 255 });

        const idle = renderTrayBitmap(size, false, theme);
        assert.equal(pixelAt(idle, size, RAY.x, RAY.y).alpha, 0, 'no rays while idle');
        assert.deepEqual(pixelAt(idle, size, FACE.x, FACE.y), { hex: WHITE, alpha: 255 });
      });
    }
  }

  it('the recording mark is never the error red of Fase 1 (#F87171)', () => {
    for (const theme of THEMES) {
      const bitmap = renderTrayBitmap(32, true, theme);
      for (let py = 0; py < 32; py++) {
        for (let px = 0; px < 32; px++) {
          const { hex, alpha } = pixelAt(bitmap, 32, (px + 0.5) / 32, (py + 0.5) / 32);
          if (alpha === 255) assert.notEqual(hex, '#F87171');
        }
      }
    }
  });

  it('TRAY_COLORS is what the bitmap draws', () => {
    for (const theme of THEMES) assert.equal(TRAY_COLORS[theme].dot.toUpperCase(), EXPECTED[theme]);
  });
});

describe('tray icon contrast against the taskbar (FR-DS-15, D5)', () => {
  // The real taskbar colour is measured by hand in V-DS-2; black and white are the extremes.
  const bars: Record<TaskbarTheme, string[]> = { dark: [BLACK], light: [WHITE], unknown: [BLACK, WHITE] };
  for (const theme of THEMES) {
    it(`${theme} taskbar: recording rays ≥ ${GRAPHIC_MIN_CONTRAST}:1`, () => {
      for (const bar of bars[theme]) {
        const ratio = contrastRatio(TRAY_COLORS[theme].dot, bar);
        assert.ok(ratio >= GRAPHIC_MIN_CONTRAST, `rays on ${bar}: ${ratio.toFixed(2)}:1`);
      }
    });
  }

  it('the mascot reads on any bar: the outline on white, the face on black', () => {
    assert.ok(contrastRatio(OUTLINE, WHITE) >= GRAPHIC_MIN_CONTRAST);
    assert.ok(contrastRatio(WHITE, BLACK) >= GRAPHIC_MIN_CONTRAST);
  });
});
