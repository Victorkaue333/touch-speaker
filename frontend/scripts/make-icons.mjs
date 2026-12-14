// Writes the grid pictures of the mascot "Teclinha" from src/main/mascot.ts (docs/DESIGN.md §14):
//   docs/assets/logo.svg (horizontal), logo-vertical.svg, bandeja-16.svg (+ -branco, -preto: monochrome);
//   src/renderer/mascot/sem-som.svg and erro.svg — the two states Victor's pictures have no pose for.
// The app icon (build/icon.ico, icon.icns, icon.png) and the pronto, ouvindo, transcrevendo and colado states are
// no longer written here: they come from Victor's pictures in docs/assets/mascote/, reduced once (docs/DESIGN.md
// §14), and this script leaves them alone. Deterministic: the same grids always write the same bytes.
//
// Run: npm run build && node scripts/make-icons.mjs   (the files are committed; rerun only when a grid changes)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import mascot from '../dist/main/mascot.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assetsDir = join(root, '..', 'docs', 'assets');
const statesDir = join(root, 'src', 'renderer', 'mascot');

// ---- SVG: one <rect> per horizontal run of a colour, grouped by colour ---------------------------------

function svgPixels(grid, colors = mascot.MASCOT_COLORS) {
  const byColor = new Map();
  grid.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const ch = row[x];
      let end = x + 1;
      while (row[end] === ch) end++;
      const fill = colors[ch];
      if (fill) {
        if (!byColor.has(fill)) byColor.set(fill, []);
        byColor.get(fill).push(`<rect x="${x}" y="${y}" width="${end - x}" height="1"/>`);
      }
      x = end;
    }
  });
  return [...byColor].map(([fill, rects]) => `<g fill="${fill}">${rects.join('')}</g>`).join('\n    ');
}

const NOTE = (what) =>
  `<!-- ${what} — gerado por frontend/scripts/make-icons.mjs a partir de frontend/src/main/mascot.ts; não editar à mão.
     Pixel art: shape-rendering crispEdges; mostre em múltiplos inteiros do tamanho da grade e, se rasterizar,
     use image-rendering: pixelated (docs/DESIGN.md §14). -->`;

function pixelSvg(grid, what, colors) {
  const n = grid[0].length;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges">
  ${NOTE(what)}
  ${svgPixels(grid, colors)}
</svg>
`;
}

const FONT = `font-family="Inter, 'Segoe UI', Helvetica, Arial, sans-serif"`; // GitHub does not load Inter: fallbacks

function logoHorizontal() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="200" viewBox="0 0 720 200" role="img" aria-labelledby="title">
  <title id="title">Touch Speaker</title>
  ${NOTE('Logo horizontal do Touch Speaker: a Teclinha e o nome')}
  <g transform="translate(20 20) scale(5)" shape-rendering="crispEdges">
    ${svgPixels(mascot.mascotGrid('pronto'))}
  </g>
  <text x="200" y="112" ${FONT} font-size="64" font-weight="700" fill="#13A89E">Touch <tspan fill="#8B8B95">Speaker</tspan></text>
  <text x="203" y="148" ${FONT} font-size="22" fill="#8B8B95">fale · solte · está escrito</text>
</svg>
`;
}

function logoVertical() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="320" viewBox="0 0 360 320" role="img" aria-labelledby="title">
  <title id="title">Touch Speaker</title>
  ${NOTE('Logo vertical do Touch Speaker: a Teclinha sobre o nome')}
  <g transform="translate(84 4) scale(6)" shape-rendering="crispEdges">
    ${svgPixels(mascot.mascotGrid('pronto'))}
  </g>
  <text x="180" y="250" text-anchor="middle" ${FONT} font-size="48" font-weight="700" fill="#13A89E">Touch <tspan fill="#8B8B95">Speaker</tspan></text>
  <text x="180" y="290" text-anchor="middle" ${FONT} font-size="20" fill="#8B8B95">fale · solte · está escrito</text>
</svg>
`;
}

mkdirSync(statesDir, { recursive: true });
writeFileSync(join(assetsDir, 'logo.svg'), logoHorizontal());
writeFileSync(join(assetsDir, 'logo-vertical.svg'), logoVertical());
writeFileSync(join(assetsDir, 'bandeja-16.svg'), pixelSvg(mascot.MASCOT_16, 'Teclinha 16 px, a da bandeja (os raios só gravando)'));
const mono = mascot.monoGrid(mascot.MASCOT_16);
writeFileSync(join(assetsDir, 'bandeja-16-branco.svg'), pixelSvg(mono, 'Teclinha 16 px monocromática, branca (barras escuras)', { K: '#FFFFFF', R: '#FFFFFF' }));
writeFileSync(join(assetsDir, 'bandeja-16-preto.svg'), pixelSvg(mono, 'Teclinha 16 px monocromática, preta (barras claras)', { K: '#000000', R: '#000000' }));
for (const state of ['sem-som', 'erro']) {
  writeFileSync(join(statesDir, `${state}.svg`), pixelSvg(mascot.mascotGrid(state), `Teclinha, estado "${state}"`));
}
console.log('docs/assets/*.svg and src/renderer/mascot/{sem-som,erro}.svg written');
