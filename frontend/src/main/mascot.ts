// The mascot "Teclinha" — a white key with a teal headset, a speech balloon and amber rays — chosen by Victor on
// 14/dez/2026 as the app's logo (docs/DESIGN.md §14). Drawn here, by hand, as pixel-art grids, for the sizes where
// Victor's own pictures (docs/assets/mascote/, reduced to src/renderer/mascot/*.png and build/icon.*) turn into a
// blur or have no pose: the tray (icon-bitmap.ts) and, through scripts/make-icons.mjs, docs/assets/*.svg and the
// "sem-som" and "erro" states (src/renderer/mascot/*.svg). No `electron` import, so tests can read the pixels.
import { hexToRgb } from '../shared/palette';

/** Colour of each grid character; '.' is transparent. */
export const MASCOT_COLORS: Readonly<Record<string, string>> = {
  K: '#28292B', // outline, graphite
  W: '#FFFFFF', // the key's face
  g: '#D5DDDD', // shade on the face's right edge
  T: '#13A89E', // brand teal: headset, body
  D: '#0D7A72', // teal shadow
  L: '#45CCC0', // teal highlight
  C: '#FF8A9A', // coral: cheeks, tongue
  A: '#F5A623', // amber: rays, "?"
  E: '#E5484D', // red: the "!" of the error state
  R: '#F5A623', // the 16 px rays: amber in icons; in the tray only while recording, in the tray's dot colour
};

const BLANK = '.'.repeat(32);

/** 32×32 body: headset, face blank (rows 14–19, cols 6–18), no balloon and no rays. */
const BODY_32: readonly string[] = [
  BLANK,
  BLANK,
  BLANK,
  BLANK,
  '...T............................',
  '...T............................',
  '........KKKKKKKKKK..............',
  '.TT...KKTTTTTTTTTTKK............',
  '.....KTTTTTTTTTTTTTTK...........',
  '....KTTTKKKKKKKKKKTTTK..........',
  '....KTTKWWWWWWWWWWKTTK..........',
  '...KTTKWWWWWWWWWWWWKTTK.........',
  '...KTKWWWWWWWWWWWWWgKTK.........',
  '...KTKWWWWWWWWWWWWWgKTK.........',
  '.KKKKKWWWWWWWWWWWWWgKKK.........',
  '.KDTTKWWWWWWWWWWWWWgKTK.........',
  '.KDTTKWWWWWWWWWWWWWgKTK.........',
  '.KDTTKWWWWWWWWWWWWWgKTK.........',
  '.KDTTKWWWWWWWWWWWWWgKTK.........',
  '.KDTTKWWWWWWWWWWWWWgKKK.........',
  '.KDTTKWWWWWWWWWWWWWgK...........',
  '.KKKKKWWWWWWWWWWWWggK...........',
  '..KTTKKKKKKKKKKKKKKKKTK.........',
  '..KTLTTTTTTTTTTTTTTTTTTK........',
  '..KTTLTTTTTTTTTTTTTTTTTK........',
  '..KDTTLTTTTTTTTTTTTTTTDK........',
  '...KDDDLDDDDDDDDDDDDDDK.........',
  '....KKKKKKKKKKKKKKKKKK..........',
  BLANK,
  BLANK,
  BLANK,
  BLANK,
];

/** Faces: rows 14–19, cols 6–18. */
const FACES = {
  happy: ['WWWWWWWWWWWWW', 'WWKKWWWWWWKKW', 'WKWWKWWWWKWWK', 'WWWWWKKKKWWWW', 'WCCWWKCCKWWCC', 'WWWWWWKKWWWWW'],
  attentive: ['WWWWWWWWWWWWW', 'WWKKWWWWWWKKW', 'WWKKWWWWWWKKW', 'WWWWWWWWWWWWW', 'WCCWWKWWKWWCC', 'WWWWWWKKWWWWW'],
  focused: ['WWWWWWWWWWWWW', 'WWWWWWWWWWWWW', 'WKKKKWWWWKKKK', 'WWWWWWWWWWWWW', 'WCCWWWKKWWWCC', 'WWWWWWWWWWWWW'],
  doubt: ['WWWWWWWWWWKKW', 'WWWWWWWWWWWWW', 'WWKKWWWWWWKKW', 'WWKKWWWWWWKKW', 'WCCWWWKKKWWCC', 'WWWWWWWWWWWWW'],
  worried: ['WWWKWWWWWWKWW', 'WWKWWWWWWWWKW', 'WWKKWWWWWWKKW', 'WWKKWWWWWWKKW', 'WWWWWWKKWWWWW', 'WCCWWKWWKWWCC'],
} as const;

/** The speech balloon, rows 13–21, cols 23–31, with a 7×5 content area (rows 15–19, cols 24–30). */
function balloon(content: readonly string[]): string[] {
  return ['.........', '.KKKKKKK.', ...content.map((row) => `K${row}K`), '.KWKKKKK.', '.KK......'];
}

const BADGES = {
  dots: balloon(['WWWWWWW', 'WWWWWWW', 'WTWTWTW', 'WWWWWWW', 'WWWWWWW']),
  check: balloon(['WWWWWWW', 'WWWWWTW', 'WWWWTWW', 'WTWTWWW', 'WWTWWWW']),
  question: balloon(['WWAAWWW', 'WWWWAWW', 'WWWAWWW', 'WWWWWWW', 'WWWAWWW']),
  exclaim: balloon(['WWWEWWW', 'WWWEWWW', 'WWWEWWW', 'WWWWWWW', 'WWWEWWW']),
  // Sound waves instead of a balloon, while listening.
  waves: ['.....T..', '..T...T.', '...T...T', 'T..T...T', '.T.T...T', 'T..T...T', '...T...T', '..T...T.', '.....T..'],
} as const;

/** Amber rays above the head, rows 3–8, cols 20–28; ' ' keeps what is below. */
const RAYS = ['AA    AA ', 'AA   AA  ', ' A  AA   ', '         ', '     AAAA', '      AAA'];

export type MascotState = 'pronto' | 'ouvindo' | 'transcrevendo' | 'colado' | 'sem-som' | 'erro';
export const MASCOT_STATES: readonly MascotState[] = ['pronto', 'ouvindo', 'transcrevendo', 'colado', 'sem-som', 'erro'];

const STATE_PARTS: Record<MascotState, { face: keyof typeof FACES; badge: keyof typeof BADGES; rays: boolean }> = {
  pronto: { face: 'happy', badge: 'dots', rays: true },
  ouvindo: { face: 'attentive', badge: 'waves', rays: false },
  transcrevendo: { face: 'focused', badge: 'dots', rays: false },
  colado: { face: 'happy', badge: 'check', rays: true },
  'sem-som': { face: 'doubt', badge: 'question', rays: false },
  erro: { face: 'worried', badge: 'exclaim', rays: false },
};

/** Paints `patch` over `grid` at (x, y); a space keeps the cell below. */
function overlay(grid: string[], patch: readonly string[], x: number, y: number): void {
  patch.forEach((row, dy) => {
    const cells = [...(grid[y + dy] ?? '')];
    [...row].forEach((ch, dx) => {
      if (ch !== ' ') cells[x + dx] = ch;
    });
    grid[y + dy] = cells.join('');
  });
}

/** The 32×32 grid of a state; 'pronto' is the logo. */
export function mascotGrid(state: MascotState): string[] {
  const parts = STATE_PARTS[state];
  const grid = [...BODY_32];
  overlay(grid, FACES[parts.face], 6, 14);
  overlay(grid, BADGES[parts.badge], parts.badge === 'waves' ? 24 : 23, 13);
  if (parts.rays) overlay(grid, RAYS, 20, 3);
  return grid;
}

/**
 * 16×16, drawn on its own for the tray and the smallest icons: no balloon, dot eyes. 'R' marks the rays — drawn
 * in the icons, and in the tray only while recording, in the top-right corner (the old recording dot's place).
 */
export const MASCOT_16: readonly string[] = [
  '............R..R',
  '....KKKKKKK.R.R.',
  '...KTTTTTTTK....',
  '..KTKKKKKKKTK.RR',
  '.KTKWWWWWWWWKTK.',
  'KKKKWWWWWWWWKKK.',
  'KTTKWKWWWWKWKTK.',
  'KTTKWKWWWWKWKTK.',
  'KTTKCWKKKKWCKTK.',
  'KTTKWWKCCKWWKKK.',
  'KKKKWWWKKWWgK...',
  '.KTKKKKKKKKKKK..',
  '.KLTTTTTTTTTTTK.',
  '.KDLTTTTTTTTTDK.',
  '..KDDDDDDDDDDK..',
  '...KKKKKKKKKK...',
];

/** Monochrome line art (tray and menu bar): the outline, the face's features and the rays; every fill open. 'R' stays a marker. */
export function monoGrid(grid: readonly string[]): string[] {
  return grid.map((row) => row.replace(/[WgCTDL]/g, '.').replace(/[^.R]/g, 'K'));
}

/** Straight RGBA, top row first. */
type Canvas = { size: number; pixels: Uint8Array };

/** Paints a grid at integer `scale` (nearest neighbour, so the pixel art stays crisp) with its top-left at (x, y). */
function paint(canvas: Canvas, grid: readonly string[], scale: number, x: number, y: number, colors = MASCOT_COLORS): void {
  grid.forEach((row, gy) =>
    [...row].forEach((ch, gx) => {
      const hex = colors[ch];
      if (!hex) return;
      const { r, g, b } = hexToRgb(hex);
      for (let py = y + gy * scale; py < y + (gy + 1) * scale; py++) {
        for (let px = x + gx * scale; px < x + (gx + 1) * scale; px++) {
          const o = (py * canvas.size + px) * 4;
          canvas.pixels.set([r, g, b, 255], o);
        }
      }
    }),
  );
}

/** Straight RGBA of one grid at `scale`, `size` = grid width × scale. */
export function gridRgba(grid: readonly string[], scale: number, colors = MASCOT_COLORS): Uint8Array {
  const size = (grid[0]?.length ?? 0) * scale;
  const canvas = { size, pixels: new Uint8Array(size * size * 4) };
  paint(canvas, grid, scale, 0, 0, colors);
  return canvas.pixels;
}
