import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';

// TEST-019 — docs/DESIGN.md §6.5 (Victor, 18/out/2026): the dropdowns of Configurações are customizable selects
// (appearance: base-select, Chromium 152 of Electron 44.9.0) with the Lucide chevron-down and check; the
// checkbox, switch and radio are drawn on the tokens. Contrast stays with tokens.test.ts.

const DIR = path.join(__dirname, '..', '..', 'src', 'renderer', 'main-window');
const css = readFileSync(path.join(DIR, 'main-window.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const html = readFileSync(path.join(DIR, 'index.html'), 'utf8');
const script = readFileSync(path.join(DIR, 'main-window.ts'), 'utf8');

describe('customizable selects (docs/DESIGN.md §6.5)', () => {
  it('select and its picker opt into base-select; the default arrow and checkmark are hidden', () => {
    assert.match(css, /select,\s*::picker\(select\)\s*\{\s*appearance:\s*base-select;/);
    assert.match(css, /select::picker-icon,\s*option::checkmark\s*\{\s*display:\s*none;/);
    assert.match(css, /::picker\(select\)\s*\{[^}]*max-height:\s*280px;[^}]*overflow-y:\s*auto;/);
    assert.match(css, /option\s*\{[^}]*min-height:\s*32px;/);
  });

  it('every select of index.html starts with the trigger: selectedcontent and the Lucide chevron-down', () => {
    const selects = [...html.matchAll(/<select\b[^>]*>([\s\S]*?)<\/select>/g)].map((m) => m[1] ?? '');
    assert.equal(selects.length, 3);
    for (const inner of selects) {
      assert.match(inner, /^<button type="button" class="select-trigger"><selectedcontent><\/selectedcontent><svg class="select-chevron"/);
      assert.ok(inner.includes('<path d="m6 9 6 6 6-6" />'), 'chevron-down of Lucide 1.52.0');
    }
  });

  it('filling the options keeps the trigger and adds the check to each option', () => {
    assert.match(script, /for \(const old of Array\.from\(select\.querySelectorAll\('option'\)\)\) old\.remove\(\);/);
    assert.match(script, /byId<HTMLTemplateElement>\('icon-option-check'\)/);
    assert.ok(html.includes('<template id="icon-option-check"><svg class="option-check"'));
  });

  it('checkbox, switch and radio are drawn on the tokens, without the native accent colour', () => {
    assert.doesNotMatch(css, /accent-color/);
    assert.match(css, /input\[type='checkbox'\],\s*input\[type='radio'\]\s*\{[^}]*appearance:\s*none;/);
    assert.match(css, /input\[type='checkbox'\]\[role='switch'\]\s*\{/);
  });
});

// UX review of the main window (Victor, 10/dez/2026; docs/DESIGN.md §6.5).
describe('main window UX fixes (docs/DESIGN.md §6.5)', () => {
  it('reduced motion stops every transition, pseudo-elements included, over the more specific rules', () => {
    const block = /@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    assert.match(block, /\*,\s*\*::before,\s*\*::after\s*\{\s*transition: none !important;/);
  });

  it('a keyboard-highlighted option shows the focus ring, inset', () => {
    assert.match(css, /option:focus-visible\s*\{[^}]*outline: var\(--ts-focus-ring\);[^}]*outline-offset: calc\(-1 \* var\(--ts-focus-ring-offset\)\);/);
  });

  it('the current nav item and a hovered one have different fills', () => {
    const hover = /\.nav-item:hover\s*\{[^}]*background:\s*([^;]+);/.exec(css)?.[1];
    const current = /\.nav-item\[aria-current='page'\]\s*\{[^}]*background:\s*([^;]+);/.exec(css)?.[1];
    assert.ok(hover && current && hover !== current, `${hover} vs ${current}`);
  });

  it('"Seu uso": four equal columns, 2 × 2 on a narrow card, never one block alone', () => {
    assert.match(css, /\.stats\s*\{[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
    assert.match(css, /@container \(max-width: 600px\)\s*\{\s*\.stats\s*\{\s*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    assert.equal([...html.matchAll(/<div class="stat">/g)].length, 4);
    assert.match(html, /class="card card-wide card-usage"/);
  });

  it('the section header is sticky on the page fill; Histórico keeps search, "Apagar tudo" and its confirmation in it', () => {
    assert.match(css, /\.section > \.section-title,\s*\.section-head\s*\{[^}]*position: sticky;[^}]*background: var\(--ts-bg\);/);
    const head = html.slice(html.indexOf('<div class="section-head">'), html.indexOf('id="history-unsaved"'));
    for (const id of ['history-title', 'history-toolbar', 'history-search', 'history-clear', 'history-confirm']) assert.ok(head.includes(`id="${id}"`), id);
  });

  it('Estado and Chave da Groq: the check when ready, and the key row is a button to Configurações', () => {
    assert.match(script, /setTone\(stateCard, 'ok'\);\s*byId\('home-state'\)\.textContent = s\.stateReady;/);
    assert.match(script, /setTone\(byId\('home-key-card'\), noKey \? 'warning' : 'ok'\);/);
    assert.equal([...html.matchAll(/class="glyph glyph-ok"/g)].length, 2);
    assert.match(html, /<button type="button" class="state state-link" id="home-key-link" aria-labelledby="home-key-title home-key">/);
    assert.match(script, /byId\('home-key-link'\)\.addEventListener\('click', openKeySettings\);/);
  });
});
