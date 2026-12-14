import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { contrastRatio, GRAPHIC_MIN_CONTRAST, TEXT_MIN_CONTRAST } from '../shared/contrast';
import { DERIVED, PALETTE, TRAY_COLORS } from '../shared/palette';
import { ACCENTS, PILL_BACKGROUNDS, PILL_METER_TO_WHITE, PILL_METERS } from '../shared/appearance';
import { MASCOT_COLORS } from '../main/mascot';

// Spec docs/spec/features/design-system.md — §9.3 (tokens), §9.4 B (contrast), §9.5 (base), §14 crit. 1, 2,
// 17 and 18, RISK-novo-1 and RISK-novo-3. Reads the sources, not dist/ (dist/test runs from frontend/dist).
const SRC = path.join(__dirname, '..', '..', 'src');
const RENDERER = path.join(SRC, 'renderer');
const DIST_RENDERER = path.join(__dirname, '..', 'renderer');

const read = (file: string) => readFileSync(path.join(RENDERER, file), 'utf8');
const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

interface CssBlock {
  prelude: string;
  body: string;
}

/** Top-level blocks of a stylesheet (`prelude { body }`), with nested braces kept inside `body`. */
function cssBlocks(css: string): CssBlock[] {
  const blocks: CssBlock[] = [];
  let depth = 0;
  let start = 0;
  let open = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      if (depth === 0) open = i;
      depth++;
    } else if (css[i] === '}') {
      depth--;
      if (depth === 0) {
        blocks.push({ prelude: css.slice(start, open).trim(), body: css.slice(open + 1, i) });
        start = i + 1;
      }
    }
  }
  assert.equal(depth, 0, 'unbalanced braces');
  return blocks;
}

/** Custom properties declared directly in a block body. */
function customProperties(body: string): Map<string, string> {
  const props = new Map<string, string>();
  for (const match of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name && value) {
      assert.ok(!props.has(name), `${name} declared twice in one block`);
      props.set(name, value.trim());
    }
  }
  return props;
}

const tokensCss = stripComments(read('tokens.css'));
const topBlocks = cssBlocks(tokensCss);

const light = new Map<string, string>();
for (const block of topBlocks.filter((b) => b.prelude === ':root')) {
  for (const [name, value] of customProperties(block.body)) {
    assert.ok(!light.has(name), `${name} declared twice in :root`);
    light.set(name, value);
  }
}

const darkMedia = topBlocks.filter((b) => /^@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/.test(b.prelude));
assert.equal(darkMedia.length, 1, 'tokens.css needs exactly one @media (prefers-color-scheme: dark)');
const darkRoots = cssBlocks(darkMedia[0]?.body ?? '').filter((b) => b.prelude === ':root');
assert.equal(darkRoots.length, 1, 'the dark media query needs exactly one :root');
const dark = customProperties(darkRoots[0]?.body ?? '');

// D14: the pill is graphite in both themes, so a `.pill` block re-declares its text and state colours there.
const pillBlocks = topBlocks.filter((b) => b.prelude === '.pill');
assert.equal(pillBlocks.length, 1, 'tokens.css needs exactly one .pill block');
const pill = customProperties(pillBlocks[0]?.body ?? '');
const PILL_TOKENS = ['--ts-text', '--ts-text-muted', '--ts-recording', '--ts-working', '--ts-notice', '--ts-error'];

type Theme = 'light' | 'dark';
const THEMES: readonly Theme[] = ['light', 'dark'];

/** Value of a token in a theme, following `var(--…)` references; the dark theme falls back to :root. */
function resolve(token: string, theme: Theme, seen: string[] = [], over?: Map<string, string>): string {
  assert.ok(!seen.includes(token), `circular var(): ${[...seen, token].join(' → ')}`);
  const raw = over?.get(token) ?? (theme === 'dark' ? dark.get(token) : undefined) ?? light.get(token);
  assert.ok(raw !== undefined, `${token} is not defined for the ${theme} theme`);
  const ref = /^var\((--[\w-]+)\)$/.exec(raw);
  return ref?.[1] ? resolve(ref[1], theme, [...seen, token], over) : raw.toLowerCase();
}

/** `over`: the custom properties of a preset block, which win over the theme as in the cascade. */
function hexOf(token: string, theme: Theme, over?: Map<string, string>): string {
  const value = resolve(token, theme, [], over);
  assert.match(value, /^#[0-9a-f]{6}$/, `${token} (${theme}) must resolve to #rrggbb, got ${value}`);
  return value;
}

/** §9.3: the semantic tokens, defined once per theme. */
const SEMANTIC = [
  '--ts-bg',
  '--ts-surface',
  '--ts-card',
  '--ts-hover',
  '--ts-text',
  '--ts-text-muted',
  '--ts-accent',
  '--ts-accent-fill',
  '--ts-on-accent',
  '--ts-secondary-fill',
  '--ts-on-secondary',
  '--ts-border',
  '--ts-border-strong',
  '--ts-focus',
  '--ts-recording',
  '--ts-working',
  '--ts-notice',
  '--ts-error',
  '--ts-pill-surface',
  '--ts-pill-border',
];

/** §9.5: the base for the main window (plus the pill's own pulse durations). Defined once, in :root. */
const BASE = [
  '--ts-font-sans',
  '--ts-font-mono',
  '--ts-font-size-xs',
  '--ts-font-size-sm',
  '--ts-font-size-md',
  '--ts-font-size-lg',
  '--ts-font-size-xl',
  '--ts-font-weight-regular',
  '--ts-font-weight-medium',
  '--ts-font-weight-semibold',
  '--ts-space-1',
  '--ts-space-2',
  '--ts-space-3',
  '--ts-space-4',
  '--ts-space-5',
  '--ts-space-6',
  '--ts-space-4-5',
  '--ts-space-7',
  '--ts-space-8',
  '--ts-radius-sm',
  '--ts-radius-md',
  '--ts-radius-pill',
  '--ts-shadow-float',
  '--ts-duration-enter',
  '--ts-duration-exit',
  '--ts-focus-ring',
  '--ts-focus-ring-offset',
  // D15: the filled accent button's hover (a color-mix, checked below) and the mascot's two decoration colours.
  '--ts-accent-hover',
  '--ts-amber',
  '--ts-coral',
];
const PILL_ONLY_BASE = ['--ts-duration-pulse', '--ts-duration-pulse-stagger'];
/** aparencia-personalizavel D1, D5: the six accent primitives the themes point at, and the control heights. */
const ACCENT_PRIMITIVES = [
  '--ts-accent-text-light',
  '--ts-accent-fill-light',
  '--ts-accent-focus-light',
  '--ts-accent-text-dark',
  '--ts-accent-fill-dark',
  '--ts-accent-focus-dark',
];
const CONTROL_HEIGHTS = ['--ts-control-lg', '--ts-control-md', '--ts-control-sm', '--ts-control-xs'];

/** `PALETTE` key → primitive token. */
const PRIMITIVE_TOKEN: Record<keyof typeof PALETTE, string> = {
  alabaster: '--ts-palette-alabaster',
  candle: '--ts-palette-candle',
  blackHole: '--ts-palette-black-hole',
  slateGreen: '--ts-palette-slate-green',
  mossGreen: '--ts-palette-moss-green',
  apricot: '--ts-palette-apricot',
  teal: '--ts-palette-teal',
};

describe('tokens.css: themes (FR-DS-02, FR-DS-05)', () => {
  it('the dark theme defines exactly the semantic tokens of §9.3', () => {
    assert.deepEqual([...dark.keys()].sort(), [...SEMANTIC].sort());
  });

  it('the light theme defines the same semantic tokens, and :root holds nothing else but primitives and base', () => {
    for (const token of SEMANTIC) assert.ok(light.has(token), `${token} missing from the light theme`);
    const allowed = new Set([
      ...SEMANTIC,
      ...BASE,
      ...PILL_ONLY_BASE,
      ...ACCENT_PRIMITIVES,
      ...CONTROL_HEIGHTS,
      ...Object.values(PRIMITIVE_TOKEN),
    ]);
    for (const token of light.keys()) assert.ok(allowed.has(token), `unexpected token in :root: ${token}`);
  });

  it('the pill is opaque graphite in both themes, with its own edge (D3, D14, D15)', () => {
    for (const theme of THEMES) {
      assert.equal(hexOf('--ts-pill-surface', theme), '#28292b');
      // Lighter than the dark --ts-border (#37373d, 1.23:1 on the pill), so the edge shows on a #18181b desktop.
      assert.equal(hexOf('--ts-pill-border', theme), '#494a4c');
    }
  });

  it('inside the pill, text and state colours are the dark theme values in both themes (D14)', () => {
    assert.deepEqual([...pill.keys()].sort(), [...PILL_TOKENS].sort());
    for (const token of PILL_TOKENS) assert.equal(pill.get(token)?.toLowerCase(), hexOf(token, 'dark'), token);
  });

  it('every colour token resolves to an opaque #rrggbb in both themes', () => {
    for (const theme of THEMES) for (const token of SEMANTIC) hexOf(token, theme);
  });

  it('the manual-theme blocks (data-theme) repeat the light and dark themes exactly (FR-UI-39…42)', () => {
    for (const theme of THEMES) {
      const blocks = topBlocks.filter((b) => b.prelude === `:root[data-theme='${theme}']`);
      assert.equal(blocks.length, 1, `tokens.css needs exactly one :root[data-theme='${theme}']`);
      const manual = customProperties(blocks[0]?.body ?? '');
      const auto = theme === 'dark' ? dark : new Map(SEMANTIC.map((t) => [t, light.get(t) ?? '']));
      assert.deepEqual(new Map([...manual].sort()), new Map([...auto].sort()), `data-theme='${theme}' drifted`);
    }
  });

  it('the light theme is soft white: page #fafafa, sidebar and cards white, graphite text (D15, Victor, 14/dez/2026)', () => {
    assert.equal(hexOf('--ts-bg', 'light'), '#fafafa');
    assert.equal(hexOf('--ts-card', 'light'), '#ffffff');
    assert.equal(hexOf('--ts-surface', 'light'), '#ffffff');
    assert.equal(hexOf('--ts-hover', 'light'), '#f4f4f5');
    assert.equal(hexOf('--ts-border', 'light'), '#e4e4e7');
    assert.equal(hexOf('--ts-text', 'light'), '#28292b');
    assert.equal(hexOf('--ts-text-muted', 'light'), '#65656d');
  });

  it('the dark theme is the deep graphite of the brief: page, sidebar, card (D15, Victor, 14/dez/2026)', () => {
    assert.equal(hexOf('--ts-bg', 'dark'), '#18181b');
    assert.equal(hexOf('--ts-surface', 'dark'), '#222225');
    assert.equal(hexOf('--ts-card', 'dark'), '#2c2d30');
    assert.equal(hexOf('--ts-hover', 'dark'), '#35363a');
    assert.equal(hexOf('--ts-border', 'dark'), '#37373d');
    assert.equal(hexOf('--ts-text', 'dark'), '#f5f5f5');
    assert.equal(hexOf('--ts-text-muted', 'dark'), '#a1a1aa');
  });
});

describe('tokens.css: base for the main window (FR-DS-18)', () => {
  it('defines every token of §9.5', () => {
    for (const token of [...BASE, ...PILL_ONLY_BASE]) assert.ok(light.has(token), `${token} missing`);
  });

  it('Inter comes first, with the fallback stack of the Fase 1 pill (FR-DS-11, FR-DS-12)', () => {
    assert.equal(light.get('--ts-font-sans'), "'Inter', 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif");
  });

  it('the monospace is the system stack, no embedded font (D15)', () => {
    assert.equal(light.get('--ts-font-mono'), "ui-monospace, 'Cascadia Mono', Consolas, 'SF Mono', Menlo, monospace");
  });

  it('amber and coral are the mascot colours (D15)', () => {
    assert.equal(light.get('--ts-amber'), MASCOT_COLORS.A?.toLowerCase());
    assert.equal(light.get('--ts-coral'), MASCOT_COLORS.C?.toLowerCase());
  });

  it('interaction durations sit in 150–250 ms, and the exit ends before the pill window hides (D15)', () => {
    for (const token of ['--ts-duration-enter', '--ts-duration-exit']) {
      const ms = Number(/^(\d+)ms$/.exec(light.get(token) ?? '')?.[1]);
      assert.ok(ms >= 150 && ms <= 200, `${token}: ${ms}ms`);
    }
  });

  it('Inter is a local file with font-display: swap, and its OFL licence sits next to it (FR-DS-11, RISK-novo-3)', () => {
    const faces = topBlocks.filter((b) => b.prelude === '@font-face');
    assert.equal(faces.length, 1);
    const face = faces[0]?.body ?? '';
    assert.match(face, /font-family:\s*'Inter'/);
    assert.match(face, /font-display:\s*swap/);
    const url = /src:\s*url\('([^']+)'\)/.exec(face)?.[1];
    assert.equal(url, 'fonts/InterVariable.woff2');
    assert.ok(existsSync(path.join(RENDERER, url)), 'font file missing from src/renderer/fonts');
    assert.ok(existsSync(path.join(RENDERER, 'fonts', 'OFL.txt')), 'OFL.txt missing from src/renderer/fonts');
  });

  it('copy-static.mjs puts the font and the licence in dist/renderer/fonts', () => {
    assert.ok(existsSync(path.join(DIST_RENDERER, 'fonts', 'InterVariable.woff2')));
    assert.ok(existsSync(path.join(DIST_RENDERER, 'fonts', 'OFL.txt')));
  });

  it('no stylesheet points to the network', () => {
    for (const file of ['tokens.css', 'pill.css']) {
      assert.doesNotMatch(stripComments(read(file)), /https?:|\/\/|@import/i, `${file} must stay local`);
    }
  });
});

describe('pill.css and pill.html on the tokens (FR-DS-01)', () => {
  const pillCss = stripComments(read('pill.css'));

  it('has no literal colour: every colour is var(--ts-…)', () => {
    assert.doesNotMatch(pillCss, /#[0-9a-f]{3,8}\b/i);
    assert.doesNotMatch(pillCss, /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i);
  });

  it('defines no token of its own (no palette per window)', () => {
    assert.doesNotMatch(pillCss, /--[\w-]+\s*:/);
  });

  it('takes font family and durations from tokens', () => {
    for (const match of pillCss.matchAll(/font-family:\s*([^;]+);/g)) assert.match(match[1] ?? '', /^var\(--ts-[\w-]+\)$/);
    assert.doesNotMatch(pillCss, /\d+m?s\b/, 'durations come from --ts-duration-*');
  });

  it('pill.html loads tokens.css before pill.css, with the CSP unchanged', () => {
    const html = read('pill.html');
    const tokensAt = html.indexOf('href="tokens.css"');
    const pillAt = html.indexOf('href="pill.css"');
    assert.ok(tokensAt > 0 && pillAt > tokensAt, 'tokens.css must come before pill.css');
    assert.ok(
      html.includes(
        `content="default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self' data:; media-src 'self' blob: mediastream:"`,
      ),
      'CSP changed',
    );
  });
});

// Spec docs/spec/features/janela-principal.md §6 (NFR "Tema" and "Segurança Electron"), §8 ("Build do renderer").
describe('main window on the tokens, with its CSP (FR-DS-01, FR-UI-34, NFR-05)', () => {
  const css = stripComments(read(path.join('main-window', 'main-window.css')));
  const html = read(path.join('main-window', 'index.html'));

  it('main-window.css has no literal colour, no token of its own, no literal duration and nothing from the network', () => {
    assert.doesNotMatch(css, /#[0-9a-f]{3,8}\b/i);
    assert.doesNotMatch(css, /\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/i);
    assert.doesNotMatch(css, /--[\w-]+\s*:/);
    assert.doesNotMatch(css, /\d+m?s\b/, 'durations come from --ts-duration-*');
    assert.doesNotMatch(css, /https?:|\/\/|@import/i);
    for (const match of css.matchAll(/font-family:\s*([^;]+);/g)) assert.match(match[1] ?? '', /^var\(--ts-[\w-]+\)$/);
  });

  it('index.html loads ../tokens.css before main-window.css, with the strict CSP of the spec', () => {
    const tokensAt = html.indexOf('href="../tokens.css"');
    const ownAt = html.indexOf('href="main-window.css"');
    assert.ok(tokensAt > 0 && ownAt > tokensAt, 'tokens.css must come before main-window.css');
    assert.ok(
      html.includes(
        `content="default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"`,
      ),
      'CSP changed',
    );
    assert.doesNotMatch(html, /'unsafe-inline'|<style|\sstyle=|\son[a-z]+=/i, 'no inline style or handler');
  });

  it('index.html has no interface text: every text comes from app:get-strings (FR-UI-10)', () => {
    const body = html.slice(html.indexOf('<body>')).replace(/<!--[\s\S]*?-->/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
    const text = body.replace(/<[^>]+>/g, '').trim();
    assert.equal(text, '');
  });

  it('every id the script looks up exists in index.html, so the window never dies blank at load', () => {
    const script = readFileSync(path.join(RENDERER, 'main-window', 'main-window.ts'), 'utf8');
    const ids = new Set([...html.matchAll(/\sid="([\w-]+)"/g)].map((m) => m[1]));
    const wanted = [
      ...[...script.matchAll(/(?:byId|svgById)(?:<[^>]+>)?\('([\w-]+)'\)/g)].map((m) => m[1]),
      ...[...script.matchAll(/^\s+\w+: '(f-[\w-]+)',$/gm)].map((m) => m[1]),
    ];
    const fields = [...html.matchAll(/data-field="(\w+)"/g)].map((m) => m[1]);
    assert.ok(wanted.length > 20 && fields.length === 9, 'the patterns still find the lookups');
    for (const id of [...wanted, ...fields.map((f) => `e-${f}`)]) assert.ok(ids.has(id), `#${id} missing from index.html`);
  });

  it('copy-static.mjs puts the window page next to its script, with the Lucide licence (docs/DESIGN.md §11)', () => {
    for (const file of ['index.html', 'main-window.css', 'main-window.js', 'LICENSE-lucide.txt']) {
      assert.ok(existsSync(path.join(DIST_RENDERER, 'main-window', file)), file);
    }
    assert.match(read(path.join('main-window', 'LICENSE-lucide.txt')), /^ISC License/);
  });
});

describe('contrast pairs of §9.4 B (FR-DS-17)', () => {
  const pairs: { fg: string; bg: string; min: number }[] = [
    { fg: '--ts-text', bg: '--ts-bg', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text', bg: '--ts-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text-muted', bg: '--ts-bg', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text-muted', bg: '--ts-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-accent', bg: '--ts-bg', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-accent', bg: '--ts-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-on-accent', bg: '--ts-accent-fill', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-on-secondary', bg: '--ts-secondary-fill', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-error', bg: '--ts-bg', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-error', bg: '--ts-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-notice', bg: '--ts-bg', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-notice', bg: '--ts-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-recording', bg: '--ts-bg', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-recording', bg: '--ts-surface', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-working', bg: '--ts-bg', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-working', bg: '--ts-surface', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-focus', bg: '--ts-bg', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-focus', bg: '--ts-surface', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-border-strong', bg: '--ts-bg', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-border-strong', bg: '--ts-surface', min: GRAPHIC_MIN_CONTRAST },
    // Cards, entries and popups (--ts-card) and the hover fill of the buttons and options on them (--ts-hover).
    { fg: '--ts-text', bg: '--ts-card', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text-muted', bg: '--ts-card', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-accent', bg: '--ts-card', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-error', bg: '--ts-card', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-notice', bg: '--ts-card', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-focus', bg: '--ts-card', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-border-strong', bg: '--ts-card', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-text', bg: '--ts-hover', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text-muted', bg: '--ts-hover', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-accent', bg: '--ts-hover', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-error', bg: '--ts-hover', min: TEXT_MIN_CONTRAST },
    // 14/dez/2026: the warning badge of a hovered "Configuração" card and the paste notice of a hovered Histórico row.
    { fg: '--ts-notice', bg: '--ts-hover', min: TEXT_MIN_CONTRAST },
    // The main window's destructive button: its text on the error fill (docs/DESIGN.md §6.5).
    { fg: '--ts-on-accent', bg: '--ts-error', min: TEXT_MIN_CONTRAST },
    // The pill: text, timer, hint, error and notice are text; dot, bars and dots are graphics.
    { fg: '--ts-text', bg: '--ts-pill-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-text-muted', bg: '--ts-pill-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-error', bg: '--ts-pill-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-notice', bg: '--ts-pill-surface', min: TEXT_MIN_CONTRAST },
    { fg: '--ts-recording', bg: '--ts-pill-surface', min: GRAPHIC_MIN_CONTRAST },
    { fg: '--ts-working', bg: '--ts-pill-surface', min: GRAPHIC_MIN_CONTRAST },
  ];

  for (const theme of THEMES) {
    for (const { fg, bg, min } of pairs) {
      it(`${theme}: ${fg} on ${bg} ≥ ${min}:1`, () => {
        // On the pill, the .pill block wins over the theme (D14), as in the cascade.
        const front = (bg === '--ts-pill-surface' ? pill.get(fg)?.toLowerCase() : undefined) ?? hexOf(fg, theme);
        const ratio = contrastRatio(front, hexOf(bg, theme));
        assert.ok(ratio >= min, `${ratio.toFixed(2)}:1 is below ${min}:1`);
      });
    }
  }

  it('recording and error never share a colour (FR-DS-08)', () => {
    for (const theme of THEMES) assert.notEqual(hexOf('--ts-recording', theme), hexOf('--ts-error', theme));
  });

  // TEST-novo-4 — aparencia-personalizavel FR-UI-46 (crit. 5): every pair with accent or focus, per preset × theme.
  const ACCENT_TOKENS = ['--ts-accent', '--ts-accent-fill', '--ts-focus'];
  const accentPairs = pairs.filter(({ fg, bg }) => ACCENT_TOKENS.includes(fg) || ACCENT_TOKENS.includes(bg));
  // D15: --ts-accent-hover is color-mix(in srgb, fill 85%, text) — per-channel in gamma-encoded sRGB.
  const mixHex = (a: string, b: string, weight: number) =>
    `#${[1, 3, 5]
      .map((i) => Math.round(Number.parseInt(a.slice(i, i + 2), 16) * weight + Number.parseInt(b.slice(i, i + 2), 16) * (1 - weight)))
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')}`;
  it('the accent hover is the fill 15% toward the text', () => {
    assert.equal(light.get('--ts-accent-hover'), 'color-mix(in srgb, var(--ts-accent-fill) 85%, var(--ts-text))');
  });
  for (const accent of ACCENTS) {
    for (const theme of THEMES) {
      it(`accent ${accent}, ${theme}: on-accent on the hovered fill ≥ 4.5:1`, () => {
        const over = accentPreset(accent);
        const hover = mixHex(hexOf('--ts-accent-fill', theme, over), hexOf('--ts-text', theme), 0.85);
        const ratio = contrastRatio(hexOf('--ts-on-accent', theme), hover);
        assert.ok(ratio >= TEXT_MIN_CONTRAST, `${hover}: ${ratio.toFixed(2)}:1`);
      });
    }
  }
  for (const accent of ACCENTS) {
    for (const theme of THEMES) {
      it(`accent ${accent}, ${theme}: every FR-DS-17 pair with accent and focus passes`, () => {
        const over = accentPreset(accent);
        assert.equal(accentPairs.length, 8); // accent on bg, surface, card, hover; on-accent on fill; focus on 3
        for (const { fg, bg, min } of accentPairs) {
          const ratio = contrastRatio(hexOf(fg, theme, over), hexOf(bg, theme, over));
          assert.ok(ratio >= min, `${fg} on ${bg}: ${ratio.toFixed(2)}:1 is below ${min}:1`);
        }
      });
    }
  }
  // Brief of 14/dez/2026: the current sidebar item is 8% of the accent fill over the sidebar (main-window.css), with
  // its text and icon in --ts-accent.
  it('the current sidebar item is the accent fill 8% over the sidebar', () => {
    const mainCss = read(path.join('main-window', 'main-window.css'));
    assert.match(mainCss, /\.nav-item\[aria-current='page'\]\s*\{\s*background: color-mix\(in srgb, var\(--ts-accent-fill\) 8%, var\(--ts-surface\)\);\s*color: var\(--ts-accent\);/);
  });
  for (const accent of ACCENTS) {
    for (const theme of THEMES) {
      it(`accent ${accent}, ${theme}: the accent text on the current sidebar item ≥ 4.5:1`, () => {
        const over = accentPreset(accent);
        const fill = mixHex(hexOf('--ts-accent-fill', theme, over), hexOf('--ts-surface', theme, over), 0.08);
        const ratio = contrastRatio(hexOf('--ts-accent', theme, over), fill);
        assert.ok(ratio >= TEXT_MIN_CONTRAST, `${fill}: ${ratio.toFixed(2)}:1`);
      });
    }
  }
});

/** The blocks of a selector list that holds `selector` (e.g. `:root[data-accent='azul'], .swatch[…]`). */
function presetBlock(selector: string): Map<string, string> {
  const found = topBlocks.filter((b) => b.prelude.split(',').map((part) => part.trim()).includes(selector));
  assert.equal(found.length, 1, `tokens.css needs exactly one block for ${selector}`);
  return customProperties(found[0]?.body ?? '');
}
const accentPreset = (accent: string) => presetBlock(`:root[data-accent='${accent}']`);
const px = (value: string | undefined) => {
  assert.match(value ?? '', /^\d+px$/);
  return Number.parseInt(value ?? '', 10);
};

// TEST-novo-4 — spec aparencia-personalizavel §8.2, D1–D5, D13 (crit. 5–7, 9, 27, 28).
describe('tokens.css: appearance presets (aparencia-personalizavel)', () => {
  it('each accent block defines only the six primitives, also for its swatch; teal is the default', () => {
    for (const accent of ACCENTS) {
      const block = accentPreset(accent);
      assert.deepEqual([...block.keys()].sort(), [...ACCENT_PRIMITIVES].sort(), accent);
      assert.deepEqual(presetBlock(`.swatch[data-accent='${accent}']`), block);
    }
    const teal = accentPreset('teal');
    for (const token of ACCENT_PRIMITIVES) assert.equal(teal.get(token)?.toLowerCase(), hexOf(token, 'light'), token);
  });

  it('the themes reach the accent only through the primitives (FR-UI-45)', () => {
    for (const [theme, map] of [['light', light], ['dark', dark]] as const) {
      assert.equal(map.get('--ts-accent'), `var(--ts-accent-text-${theme})`);
      assert.equal(map.get('--ts-accent-fill'), `var(--ts-accent-fill-${theme})`);
      assert.equal(map.get('--ts-focus'), `var(--ts-accent-focus-${theme})`);
    }
  });

  it('corners: §8.2 values, and sm − 2px never below 0 (D3)', () => {
    const presets = { retos: [2, 4], arredondados: [10, 16] } as const;
    for (const [name, [sm, md]] of Object.entries(presets)) {
      const block = presetBlock(`:root[data-radius='${name}']`);
      assert.deepEqual([...block.keys()].sort(), ['--ts-radius-md', '--ts-radius-sm']);
      assert.equal(px(block.get('--ts-radius-sm')), sm);
      assert.equal(px(block.get('--ts-radius-md')), md);
      assert.ok(sm - 2 >= 0);
    }
    assert.ok(px(light.get('--ts-radius-sm')) - 2 >= 0);
  });

  it('text size: §8.2 values, none below 12px (D4)', () => {
    const SIZES = ['xs', 'sm', 'md', 'lg', 'xl'].map((s) => `--ts-font-size-${s}`);
    const presets = { '112': [13, 15, 17, 20, 27], '125': [15, 16, 19, 23, 30] } as const;
    assert.deepEqual(SIZES.map((t) => px(light.get(t))), [12, 13, 15, 18, 24]);
    for (const [scale, values] of Object.entries(presets)) {
      const block = presetBlock(`:root[data-font-scale='${scale}']`);
      assert.deepEqual([...block.keys()].sort(), [...SIZES].sort());
      assert.deepEqual(SIZES.map((t) => px(block.get(t))), [...values]);
      for (const value of values) assert.ok(value >= 12);
    }
  });

  it('density: Compacta tightens spacing and control heights (§8.2, D5); Confortável is the default', () => {
    const block = presetBlock(`:root[data-density='compacta']`);
    const SPACES = ['1', '2', '3', '4', '5', '6', '4-5', '7', '8'].map((n) => `--ts-space-${n}`);
    assert.deepEqual(SPACES.map((t) => px(light.get(t))), [4, 8, 12, 16, 24, 32, 20, 40, 48]);
    assert.deepEqual(SPACES.map((t) => px(block.get(t))), [3, 6, 9, 12, 18, 24, 15, 30, 36]);
    assert.deepEqual(CONTROL_HEIGHTS.map((t) => px(block.get(t))), [32, 30, 28, 24]);
    assert.deepEqual(CONTROL_HEIGHTS.map((t) => px(light.get(t))), [36, 34, 32, 28]);
    assert.equal(block.size, SPACES.length + CONTROL_HEIGHTS.length);
  });

  it('the pill block without attribute stays, plus one preset block per background and per meter colour', () => {
    assert.equal(topBlocks.filter((b) => b.prelude === '.pill').length, 1);
    const presetPreludes = topBlocks.filter((b) => b.prelude.startsWith('.pill[')).length;
    assert.equal(presetPreludes, PILL_BACKGROUNDS.length + PILL_METERS.length);
  });

  const BG_TOKENS = new Set([...PILL_TOKENS, '--ts-pill-surface', '--ts-pill-border']);
  const pillOver = (background: string, meter?: string) =>
    new Map([...pill, ...presetBlock(`.pill[data-pill-bg='${background}']`), ...(meter ? presetBlock(`.pill[data-pill-meter='${meter}']`) : [])]);

  for (const background of PILL_BACKGROUNDS) {
    it(`pill background ${background}: opaque, its own tokens only, text ≥ 4.5:1 and "transcrevendo" ≥ 3:1 (FR-UI-66)`, () => {
      const block = presetBlock(`.pill[data-pill-bg='${background}']`);
      for (const token of block.keys()) assert.ok(BG_TOKENS.has(token), `${token} not allowed in a background block`);
      const over = pillOver(background);
      const surface = hexOf('--ts-pill-surface', 'dark', over);
      for (const token of ['--ts-text', '--ts-text-muted', '--ts-error', '--ts-notice']) {
        const ratio = contrastRatio(hexOf(token, 'dark', over), surface);
        assert.ok(ratio >= TEXT_MIN_CONTRAST, `${token}: ${ratio.toFixed(2)}:1`);
      }
      const working = contrastRatio(hexOf('--ts-working', 'dark', over), surface);
      assert.ok(working >= GRAPHIC_MIN_CONTRAST, `--ts-working: ${working.toFixed(2)}:1`);
      hexOf('--ts-pill-border', 'dark', over);
    });
  }

  it('the mascot on the pill reads on every background: its white face ≥ 3:1 (revision of 14/dez/2026)', () => {
    // The graphite outline vanishes on the grafite pill and the teal waves drop below 3:1 on laranja: decoration
    // (alt=""), the face is what shows the shape. Text and state stay in the row.
    for (const background of PILL_BACKGROUNDS) {
      const ratio = contrastRatio(MASCOT_COLORS.W ?? '', hexOf('--ts-pill-surface', 'dark', pillOver(background)));
      assert.ok(ratio >= GRAPHIC_MIN_CONTRAST, `${background}: ${ratio.toFixed(2)}:1`);
    }
  });

  it('grafite and teal repeat the pill of before (FR-UI-50)', () => {
    const over = pillOver('grafite', 'teal');
    for (const token of PILL_TOKENS) assert.equal(hexOf(token, 'dark', over), pill.get(token)?.toLowerCase(), token);
    assert.equal(hexOf('--ts-pill-surface', 'dark', over), hexOf('--ts-pill-surface', 'dark'));
    assert.equal(hexOf('--ts-pill-border', 'dark', over), hexOf('--ts-pill-border', 'dark'));
  });

  it('every meter block sets only --ts-recording, opaque', () => {
    for (const meter of PILL_METERS) {
      const block = presetBlock(`.pill[data-pill-meter='${meter}']`);
      assert.deepEqual([...block.keys()], ['--ts-recording']);
      assert.match(block.get('--ts-recording')?.toLowerCase() ?? '', /^#[0-9a-f]{6}$/);
    }
  });

  it('the substitution table turns white exactly what gets lost on the background (FR-UI-67)', () => {
    for (const background of PILL_BACKGROUNDS) {
      for (const meter of PILL_METERS) {
        if (meter === 'branco') continue;
        const over = pillOver(background, meter);
        const ratio = contrastRatio(hexOf('--ts-recording', 'dark', over), hexOf('--ts-pill-surface', 'dark', over));
        const lost = ratio < GRAPHIC_MIN_CONTRAST || (meter as string) === background;
        assert.equal(PILL_METER_TO_WHITE[background].includes(meter), lost, `${meter} on ${background}: ${ratio.toFixed(2)}:1`);
      }
    }
  });

  it('every background × effective meter colour: audio ≥ 3:1 and never the error colour (FR-UI-67, FR-DS-08)', () => {
    for (const background of PILL_BACKGROUNDS) {
      for (const meter of PILL_METERS) {
        const effective = PILL_METER_TO_WHITE[background].includes(meter) ? 'branco' : meter;
        const over = pillOver(background, effective);
        const recording = hexOf('--ts-recording', 'dark', over);
        const ratio = contrastRatio(recording, hexOf('--ts-pill-surface', 'dark', over));
        assert.ok(ratio >= GRAPHIC_MIN_CONTRAST, `${effective} on ${background}: ${ratio.toFixed(2)}:1`);
        assert.notEqual(recording, hexOf('--ts-error', 'dark', over), `${effective} on ${background}`);
      }
    }
  });

  it('main-window.css keeps literal px only from the allowed list (T3, RISK-novo-1)', () => {
    const css = stripComments(read(path.join('main-window', 'main-window.css')));
    // Shapes (hairlines, icons, dots, switch, the mascot's 32 px grid and its 2× of the screens), layout widths and
    // breakpoints; everything else is a token.
    const ALLOWED = new Set([1, 2, 3, 5, 8, 10, 12, 16, 18, 20, 32, 36, 64, 96, 160, 220, 240, 256, 260, 280, 600, 860, 880]);
    const found = [...css.matchAll(/(?<![\w.-])(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    assert.ok(found.length > 0);
    for (const value of found) assert.ok(ALLOWED.has(value), `literal ${value}px in main-window.css`);
  });
});

describe('contrastRatio (WCAG 2.x)', () => {
  it('matches the reference values', () => {
    assert.equal(contrastRatio('#000000', '#FFFFFF'), 21);
    assert.equal(contrastRatio('#7AA05A', '#7AA05A'), 1);
    // Palette as it came, spec §9.4 A.
    assert.equal(contrastRatio(PALETTE.blackHole, PALETTE.alabaster).toFixed(2), '14.11');
    assert.equal(contrastRatio(PALETTE.alabaster, PALETTE.blackHole).toFixed(2), '14.11');
    assert.equal(contrastRatio(PALETTE.slateGreen, PALETTE.blackHole).toFixed(2), '2.03');
    assert.equal(contrastRatio(PALETTE.mossGreen, '#FFFFFF').toFixed(4), '2.9985');
  });
});

describe('shared/palette.ts mirrors tokens.css (RISK-novo-1)', () => {
  it('the palette primitives are the same', () => {
    const primitives = [...light.keys()].filter((t) => t.startsWith('--ts-palette-'));
    assert.deepEqual(primitives.sort(), Object.values(PRIMITIVE_TOKEN).sort());
    for (const [key, token] of Object.entries(PRIMITIVE_TOKEN) as [keyof typeof PALETTE, string][]) {
      assert.equal(PALETTE[key].toLowerCase(), light.get(token)?.toLowerCase(), token);
    }
  });

  it('the main window frame is the page background of each theme', () => {
    assert.equal(DERIVED.bgLight.toLowerCase(), hexOf('--ts-bg', 'light'));
    assert.equal(DERIVED.bgDark.toLowerCase(), hexOf('--ts-bg', 'dark'));
  });

  it('the tray recording colours are Apricot and its darker shade; the light accent is the darker teal (D5, D12)', () => {
    assert.equal(DERIVED.tealLight.toLowerCase(), hexOf('--ts-accent', 'light'));
    assert.equal(TRAY_COLORS.dark.dot, PALETTE.apricot);
    assert.equal(TRAY_COLORS.light.dot, DERIVED.apricotDark);
  });

  it('the brand teal is the logo colour and the dark-theme accent fill, focus and recording (D12, D14, D15)', () => {
    const logo = readFileSync(path.join(SRC, '..', '..', 'docs', 'assets', 'logo.svg'), 'utf8');
    assert.match(logo, new RegExp(`fill="${PALETTE.teal}"`));
    assert.equal(hexOf('--ts-accent-fill', 'dark'), PALETTE.teal.toLowerCase());
    assert.equal(hexOf('--ts-focus', 'dark'), PALETTE.teal.toLowerCase());
    assert.equal(hexOf('--ts-accent', 'dark'), '#20b2a7');
    assert.equal(hexOf('--ts-recording', 'dark'), PALETTE.teal.toLowerCase());
    assert.equal(hexOf('--ts-accent', 'light'), '#08766f');
    assert.equal(hexOf('--ts-recording', 'light'), '#0f8a81');
  });
});
