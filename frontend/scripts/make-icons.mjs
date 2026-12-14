// Writes every picture of the mascot "Teclinha" from the grids of src/main/mascot.ts (docs/DESIGN.md §14), so the
// app, the installer, the README and the renderer share one drawing:
//   build/icon.ico (16…256 px, Windows), build/icon.icns (16…1024 px, macOS), build/icon.png (1024 px);
//   docs/assets/logo.svg (horizontal), logo-vertical.svg, bandeja-16.svg (+ -branco, -preto: monochrome);
//   src/renderer/mascot/<state>.svg — the six states for the pill and the screens.
// Pixel art scales by whole numbers only (nearest neighbour); no rasterizer dependency, no third-party asset.
// Deterministic: the same grids always write the same bytes.
//
// Run: npm run build && node scripts/make-icons.mjs   (the files are committed; rerun only when a grid changes)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import mascot from '../dist/main/mascot.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = join(root, 'build');
const assetsDir = join(root, '..', 'docs', 'assets');
const statesDir = join(root, 'src', 'renderer', 'mascot');

// ---- PNG (RGBA, 8 bit) -------------------------------------------------------------------------------

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])) >>> 0, 0);
  return Buffer.concat([head, data, crc]);
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    rows[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const icon = (size, margin = 0) => Buffer.from(mascot.appIconRgba(size, margin));
/** macOS icons leave room around the square: 100 px of 1024 (Apple's grid), in proportion at every size. */
const macIcon = (size) => icon(size, Math.round((size * 100) / 1024));

// ---- ICO: 32-bit DIB entries up to 128 px, PNG for 256 px ---------------------------------------------

function dib(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8); // XOR + AND masks
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  const xor = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    const src = (size - 1 - y) * size * 4; // bottom-up
    for (let x = 0; x < size; x++) {
      const s = src + x * 4;
      const d = (y * size + x) * 4;
      xor[d] = rgba[s + 2]; // B
      xor[d + 1] = rgba[s + 1]; // G
      xor[d + 2] = rgba[s]; // R
      xor[d + 3] = rgba[s + 3]; // A
    }
  }
  const andRow = Math.ceil(size / 32) * 4;
  return Buffer.concat([header, xor, Buffer.alloc(andRow * size)]);
}

function ico(sizes) {
  const images = sizes.map((size) => ({ size, data: size >= 256 ? png(size, icon(size)) : dib(size, icon(size)) }));
  const head = Buffer.alloc(6);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  const entries = Buffer.alloc(16 * images.length);
  let offset = 6 + entries.length;
  images.forEach(({ size, data }, i) => {
    const e = i * 16;
    entries[e] = size >= 256 ? 0 : size;
    entries[e + 1] = size >= 256 ? 0 : size;
    entries.writeUInt16LE(1, e + 4); // planes
    entries.writeUInt16LE(32, e + 6); // bits per pixel
    entries.writeUInt32LE(data.length, e + 8);
    entries.writeUInt32LE(offset, e + 12);
    offset += data.length;
  });
  return Buffer.concat([head, entries, ...images.map((i) => i.data)]);
}

// ---- ICNS: one PNG per entry, each drawn at its own size so the small ones stay crisp ------------------
// (electron-builder would otherwise shrink the 1024 px PNG with smoothing and blur the pixel art.)

const ICNS_TYPES = [
  ['icp4', 16], ['icp5', 32], ['icp6', 64], ['ic07', 128], ['ic08', 256], ['ic09', 512], ['ic10', 1024],
  ['ic11', 32], ['ic12', 64], ['ic13', 256], ['ic14', 512], // the @2x of 16, 32, 128 and 256 pt
];

function icns() {
  const entries = ICNS_TYPES.map(([type, size]) => {
    const data = png(size, macIcon(size));
    const head = Buffer.alloc(8);
    head.write(type, 0, 'ascii');
    head.writeUInt32BE(data.length + 8, 4);
    return Buffer.concat([head, data]);
  });
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'ascii');
  head.writeUInt32BE(8 + entries.reduce((n, e) => n + e.length, 0), 4);
  return Buffer.concat([head, ...entries]);
}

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

mkdirSync(buildDir, { recursive: true });
mkdirSync(statesDir, { recursive: true });
writeFileSync(join(buildDir, 'icon.png'), png(1024, macIcon(1024)));
writeFileSync(join(buildDir, 'icon.ico'), ico([16, 24, 32, 48, 64, 128, 256]));
writeFileSync(join(buildDir, 'icon.icns'), icns());
writeFileSync(join(assetsDir, 'logo.svg'), logoHorizontal());
writeFileSync(join(assetsDir, 'logo-vertical.svg'), logoVertical());
writeFileSync(join(assetsDir, 'bandeja-16.svg'), pixelSvg(mascot.MASCOT_16, 'Teclinha 16 px, a da bandeja (os raios só gravando)'));
const mono = mascot.monoGrid(mascot.MASCOT_16);
writeFileSync(join(assetsDir, 'bandeja-16-branco.svg'), pixelSvg(mono, 'Teclinha 16 px monocromática, branca (barras escuras)', { K: '#FFFFFF', R: '#FFFFFF' }));
writeFileSync(join(assetsDir, 'bandeja-16-preto.svg'), pixelSvg(mono, 'Teclinha 16 px monocromática, preta (barras claras)', { K: '#000000', R: '#000000' }));
for (const state of mascot.MASCOT_STATES) {
  writeFileSync(join(statesDir, `${state}.svg`), pixelSvg(mascot.mascotGrid(state), `Teclinha, estado "${state}"`));
}
console.log('build/icon.{png,ico,icns}, docs/assets/*.svg and src/renderer/mascot/*.svg written');
