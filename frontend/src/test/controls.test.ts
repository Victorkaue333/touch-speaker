import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { mainWindowStrings, strings as appTexts } from '../main/strings';
import { APPEARANCE_VALUES, effectivePillMeter, PILL_BACKGROUNDS, PILL_METER_TO_WHITE, PILL_METERS } from '../shared/appearance';
import { rendererFunction } from './renderer-source';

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
    assert.match(css, /option\s*\{[^}]*min-height:\s*var\(--ts-control-sm\);/);
  });

  it('every select of index.html starts with the trigger: selectedcontent and the Lucide chevron-down', () => {
    const selects = [...html.matchAll(/<select\b[^>]*>([\s\S]*?)<\/select>/g)].map((m) => m[1] ?? '');
    // Ditado: tecla, modelo, posição da pílula; Aparência: the six of aparencia-personalizavel FR-UI-62.
    assert.equal(selects.length, 10); // + mic-select (microfone-e-atalho)
    for (const inner of selects) {
      assert.match(inner, /^<button type="button" class="select-trigger"><selectedcontent><\/selectedcontent><svg class="select-chevron"/);
      assert.ok(inner.includes('<path d="m6 9 6 6 6-6" />'), 'chevron-down of Lucide 1.52.0');
    }
  });

  it('in a Configurações row the same chevron points right, and down while the list is open (D9)', () => {
    assert.match(css, /\.card-rows \.select-chevron\s*\{\s*transform: rotate\(-90deg\);/);
    assert.match(css, /\.card-rows select:open \.select-chevron\s*\{\s*transform: rotate\(0deg\);/);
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

  // 12/dez/2026: the sticky header let the settings sub-navigation and the content slide under it.
  it('each section header sits outside its scroll area; Histórico keeps search, "Apagar tudo" and its confirmation in it', () => {
    assert.doesNotMatch(css, /position:\s*sticky|scroll-padding/);
    assert.match(css, /\.content\s*\{[^}]*overflow: hidden;/);
    assert.match(css, /\.section-body\s*\{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
    assert.match(css, /\.subpage\s*\{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
    // The bare title takes the focus: margin, not padding, so its ring hugs the text inside .content.
    const bareTitle = /\.section > \.section-title\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
    assert.match(bareTitle, /margin: var\(--ts-space-6\)/);
    assert.doesNotMatch(bareTitle, /padding/);
    for (const panel of ['home', 'history', 'dictionary', 'settings']) {
      const start = html.indexOf(`data-panel="${panel}"`);
      const section = html.slice(start, html.indexOf('</section>', start));
      const title = section.indexOf('class="section-title"');
      const scroller = panel === 'settings' ? section.indexOf('<div class="settings">') : section.indexOf('<div class="section-body">');
      assert.ok(title > 0 && scroller > title, `${panel}: the title comes before the scroll area`);
      assert.ok(!section.slice(0, title).includes('section-body'), `${panel}: the title is not inside the scroll area`);
    }
    const head = html.slice(html.indexOf('<div class="section-head">'), html.indexOf('<div class="section-body">', html.indexOf('data-panel="history"')));
    for (const id of ['history-title', 'history-toolbar', 'history-search', 'history-clear', 'history-confirm']) assert.ok(head.includes(`id="${id}"`), id);
    assert.ok(!head.includes('id="history-list"'), 'the list scrolls below the header');
  });

  // 14/dez/2026 (pedido do Victor): on a wide window the 880px column sat on the left, the rest of the window empty.
  it('the 880px column is centred: every side gutter of the sections is the same, read from .content', () => {
    assert.match(css, /\.content\s*\{[^}]*container-type: inline-size;/);
    const gutter = 'max(var(--ts-space-6), calc((100cqi - 880px) / 2))';
    const rule = (selector: string): string => new RegExp(`\\n${selector.replace(/[.>]/g, (c) => `\\${c}`)}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? '';
    assert.ok(rule('.section > .section-title').includes(`margin: var(--ts-space-6) ${gutter} var(--ts-space-4);`));
    assert.ok(rule('.section > .section-subtitle').includes(`${gutter} var(--ts-space-4);`));
    assert.ok(rule('.section-head').includes(`padding: var(--ts-space-6) ${gutter} var(--ts-space-4);`));
    assert.ok(rule('.section-body').includes(`padding: var(--ts-space-1) ${gutter} var(--ts-space-6);`));
    assert.ok(rule('.status-chip').includes(`right: ${gutter};`));
    assert.ok(rule('.settings').includes(`padding-left: ${gutter};`));
    assert.ok(rule('.subpage').includes(`padding: var(--ts-space-1) ${gutter} var(--ts-space-6) var(--ts-space-1);`));
  });

  it('Configurações: the sub-navigation never scrolls, only the sub-page does', () => {
    const settings = html.slice(html.indexOf('<div class="settings">'));
    assert.ok(settings.indexOf('<nav class="subnav"') < settings.indexOf('class="subpage"'));
    assert.match(css, /\.subnav\s*\{[^}]*align-self: start;/);
    assert.doesNotMatch(/\.subnav\s*\{[^}]*\}/.exec(css)?.[0] ?? '', /overflow/);
  });

  // 14/dez/2026: "Pronto para ditar" took the place of the Como ditar, Tecla and Estado cards; the key state went to
  // the Chave da Groq card of "Configuração".
  it('"Pronto para ditar": the state as its title, with the check when ready, the hotkey cap and the Como ditar lines', () => {
    assert.match(script, /setTone\(stateCard, 'ok'\);\s*byId\('home-state'\)\.textContent = s\.home\.heroReady;/);
    assert.equal([...html.matchAll(/class="glyph glyph-ok"/g)].length, 1);
    const hero = html.slice(html.indexOf('id="home-state-card"'), html.indexOf('</article>', html.indexOf('id="home-state-card"')));
    // microfone-e-atalho (14/dez/2026): the microphone line left for the card Microfone; the two buttons came in.
    for (const id of ['home-state', 'home-hotkey', 'home-howto', 'home-configure', 'mic-test', 'hotkey-change', 'capture']) assert.ok(hero.includes(`id="${id}"`), id);
    assert.ok(!hero.includes('id="home-mic"'));
    assert.match(hero, /<kbd class="kbd" id="home-hotkey" aria-describedby="home-hotkey-label"><\/kbd>/);
  });
});

// Início redrawn (Victor, 14/dez/2026; docs/DESIGN.md §6.5): greeting, "Configuração", the chip and the sidebar card.
describe('Início, the status chip and the sidebar card (docs/DESIGN.md §6.5)', () => {
  it('the greeting follows the local hour: Bom dia 5–11, Boa tarde 12–17, Boa noite otherwise', () => {
    const greeting = rendererFunction<(home: unknown, hour: number) => string>('greetingFor');
    const home = { greetingMorning: 'Bom dia', greetingAfternoon: 'Boa tarde', greetingEvening: 'Boa noite' };
    const at = (hours: number[]) => hours.map((h) => greeting(home, h));
    assert.deepEqual(at([5, 11]), ['Bom dia', 'Bom dia']);
    assert.deepEqual(at([12, 17]), ['Boa tarde', 'Boa tarde']);
    assert.deepEqual(at([18, 23, 0, 4]), ['Boa noite', 'Boa noite', 'Boa noite', 'Boa noite']);
    assert.match(html, /<p class="section-subtitle" id="home-subtitle"><\/p>/);
    assert.match(script, /byId\('home-subtitle'\)\.textContent = s\.home\.subtitle;/);
  });

  it('the line under the greeting is short and does not repeat "Como ditar" (polish of 14/dez/2026)', () => {
    for (const platform of ['win32', 'darwin'] as const) {
      const s = mainWindowStrings(platform);
      assert.ok(!s.home.subtitle.includes('{tecla}'));
      assert.ok(!/segure|solte|cursor/i.test(s.home.subtitle), s.home.subtitle);
      assert.ok(s.home.subtitle.length <= 50, s.home.subtitle);
    }
    assert.ok(appTexts.homeHold('Ctrl direito', 500).startsWith('Segure'), 'how to dictate stays in the card');
  });

  it('"Configuração": short titles and notes, every row as tall as its tallest card (polish of 14/dez/2026)', () => {
    const home = mainWindowStrings('win32').home;
    assert.equal(home.voiceCommandsTitle, 'Pontuação por voz');
    assert.equal(home.liveCaptionTitle, 'Legenda ao vivo');
    for (const note of [home.voiceCommandsNote, home.liveCaptionNote, home.restartNote]) assert.ok(note.length <= 32, note);
    assert.match(html, /id="setup-voice-title" data-text="home\.voiceCommandsTitle"/);
    assert.match(html, /id="setup-caption-title" data-text="home\.liveCaptionTitle"/);
    assert.match(css, /\.setup-grid\s*\{[^}]*grid-auto-rows: 1fr;/);
    assert.match(css, /\.setup-card\s*\{[^}]*align-items: center;[^}]*height: 100%;/);
    assert.match(script, /view\.restartPending \? s\.home\.restartNote : text/);
  });

  it('the chip in the ready state is the one badge in the accent, dot and word (a pair tested in tokens.test.ts)', () => {
    assert.match(css, /\.badge\[data-tone='ok'\]\s*\{[^}]*color: var\(--ts-accent\);/);
    assert.match(css, /\.badge\[data-dot\]::before\s*\{[^}]*background: currentColor;/);
    assert.match(html, /class="badge status-chip" id="status-chip"[^>]*data-tone="ok" data-dot>/);
  });

  // Brief of 14/dez/2026: one badge, one clickable card, one danger confirmation, no duplicate of each.
  it('one .badge for every state badge: the chip, the sidebar, the cards and the paste notice of an entry', () => {
    assert.doesNotMatch(css, /\.entry-status|\.status-chip\[data-state/);
    assert.match(css, /\.status-chip\s*\{[^}]*position: absolute;/);
    assert.doesNotMatch(/\.status-chip\s*\{[^}]*\}/.exec(css)?.[0] ?? '', /border|font-size|padding/, 'the look is the badge\'s');
    const notice = /function statusNotice\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(notice, /element\('span', 'badge'\)/);
    assert.match(notice, /notice\.dataset\.tone = entry\.status === 'failed' \? 'error' : 'warning';/);
    for (const id of ['sidebar-status-badge', 'mic-badge', 'perm-acc-badge', 'perm-mic-badge', 'setup-key-badge']) {
      assert.match(html, new RegExp(`<span class="badge" id="${id}"`), id);
    }
  });

  it('one clickable card: the "Configuração" cards and the master-detail rows share .card-button', () => {
    assert.match(css, /\.card-button\s*\{[^}]*border: 1px solid var\(--ts-border\);[^}]*cursor: pointer;/);
    assert.match(css, /\.card-button:hover\s*\{\s*background: var\(--ts-hover\);/);
    assert.match(css, /\.card-button\[aria-current='true'\]\s*\{[^}]*border-color: var\(--ts-accent-fill\);/);
    for (const own of ['setup-card', 'entry-pick']) {
      assert.doesNotMatch(new RegExp(`\\.${own}\\s*\\{[^}]*\\}`).exec(css)?.[0] ?? '', /border|background|cursor/, own);
    }
    assert.match(script, /element\('button', 'card-button entry-pick'\)/);
  });

  it('one danger confirmation: "Apagar tudo" and a shorter retention open the same banner, focus on "Cancelar"', () => {
    assert.equal([...html.matchAll(/class="banner banner-danger"/g)].length, 2);
    assert.match(script, /historyClearButton\.hidden = true;\s*openConfirm\(historyConfirm\);/);
    assert.match(script, /retentionPending = wanted;\s*openConfirm\(retentionConfirm\);/);
    let focused = '';
    const banner = { hidden: true, querySelector: (sel: string) => (sel === '.button-ghost' ? { focus: () => (focused = 'cancel') } : null) };
    rendererFunction<(b: unknown) => void>('openConfirm')(banner);
    assert.deepEqual([banner.hidden, focused], [false, 'cancel']);
  });

  it('"Configuração": four cards, each a button named by its title and badge, described by its note', () => {
    for (const name of ['key', 'history', 'voice', 'caption']) {
      assert.match(
        html,
        new RegExp(`<button type="button" class="card-button setup-card" id="setup-${name}" aria-labelledby="setup-${name}-title setup-${name}-badge" aria-describedby="setup-${name}-note">`),
        name,
      );
    }
    assert.match(css, /\.setup-grid\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
    assert.match(script, /renderSetupCard\('key', noKey \? 'warning' : 'ok', keyText\(s, status\.groqKey\)/);
    assert.match(script, /byId\('setup-key'\)\.addEventListener\('click', openKeySettings\);/);
    assert.match(script, /byId\('setup-history'\)\.addEventListener\('click', openRetentionSettings\);/);
    // The switches come from settings:get apart from Seu uso, so a failure there never blanks the usage card.
    assert.match(script, /void loadSetupSwitches\(s, request\);\s*let stats: HistoryStatsView;/);
    const home = html.slice(html.indexOf('data-panel="home"'), html.indexOf('</section>', html.indexOf('class="card card-wide card-usage"')));
    assert.ok(home.indexOf('id="setup-key"') < home.indexOf('card-usage') && home.indexOf('card-usage') < home.indexOf('id="recent-list"'));
  });

  function chipRig(status: Record<string, unknown>, prelude = '') {
    const writes: string[] = [];
    const el = (id: string) => ({
      dataset: {} as Record<string, string>,
      set textContent(value: string) {
        writes.push(`${id}=${value}`);
      },
      replaceChildren: () => undefined,
    });
    const nodes: Record<string, ReturnType<typeof el>> = {};
    const byId = (id: string) => (nodes[id] ??= el(id));
    const texts = { status: { ready: 'Pronto', listening: 'Ouvindo', pasted: 'Colado', noKey: 'Falta a chave', hookDown: 'Tecla com problema' } };
    const render = rendererFunction<() => void>(
      'renderChip',
      {
        texts,
        currentStatus: status,
        byId,
        missingKey: (st: { groqKey: string }) => st.groqKey === 'none' || st.groqKey === 'unreadable',
        ICONS: { check: {}, alert: {} },
        iconFrom: () => ({}),
        MASCOT_OF_CHIP: scriptConst('MASCOT_OF_CHIP'),
      },
      `let pastedUntil = 0; let chipShown = ''; ${prelude}`,
    );
    return {
      render,
      writes,
      chip: () => byId('status-chip').dataset.state,
      node: () => byId('status-chip').dataset,
      mascot: () => (byId('home-mascot') as unknown as { src?: string }).src,
    };
  }

  it('the chip: hotkey down, listening, no key, pasted for a moment, else ready; a repeated state is not spoken again', () => {
    const ready = { keyboardHook: true, recording: false, groqKey: 'stored' };
    let rig = chipRig(ready);
    rig.render();
    rig.render();
    assert.equal(rig.chip(), 'ready');
    assert.deepEqual(rig.writes, ['status-chip-text=Pronto'], 'the live region changes once');
    assert.deepEqual(rig.node(), { state: 'ready', tone: 'ok', dot: '' });
    assert.equal(rig.mascot(), '../mascot/pronto-128.png');
    rig = chipRig({ ...ready, keyboardHook: false, recording: true });
    rig.render();
    assert.equal(rig.chip(), 'error');
    assert.equal(rig.node().tone, 'error');
    assert.ok(!('dot' in rig.node()), 'the warning glyph, no dot');
    assert.equal(rig.mascot(), '../mascot/erro.svg');
    rig = chipRig({ ...ready, recording: true }, 'pastedUntil = Date.now() + 60000;');
    rig.render();
    assert.equal(rig.chip(), 'listening', 'a new dictation wins over the last "Colado"');
    assert.deepEqual([rig.node().tone, rig.node().dot, rig.mascot()], ['recording', '', '../mascot/ouvindo-128.png'], 'not the look of "Pronto"');
    rig = chipRig({ ...ready, groqKey: 'unreadable' });
    rig.render();
    assert.equal(rig.chip(), 'warning');
    assert.equal(rig.mascot(), '../mascot/erro.svg');
    rig = chipRig(ready, 'pastedUntil = Date.now() + 60000;');
    rig.render();
    assert.equal(rig.chip(), 'pasted');
    assert.equal(rig.node().tone, 'ok');
    assert.equal(rig.mascot(), '../mascot/colado-128.png');
    assert.match(html, /<p class="badge status-chip" id="status-chip" role="status" aria-live="polite" data-state="ready"/);
    assert.equal([...html.matchAll(/class="badge status-chip"/g)].length, 1, 'one chip, one live region');
  });

  it('"Colado" only when the entry just saved was pasted; its text is never read', async () => {
    const run = async (entry: Record<string, unknown> | undefined) => {
      let rendered = 0;
      const note = rendererFunction<() => Promise<void>>(
        'notePasted',
        {
          bridge: { history: { list: async () => ({ entries: entry ? [entry] : [] }) } },
          renderChip: () => void rendered++,
          window: { setTimeout: () => 0 },
          PASTED_VISIBLE_MS: 4000,
        },
        'let pastedUntil = 0;',
      );
      await note();
      return rendered;
    };
    const now = new Date().toISOString();
    assert.equal(await run({ status: 'inserted', createdAt: now }), 1);
    assert.equal(await run({ status: 'copied', createdAt: now }), 0);
    assert.equal(await run({ status: 'failed', createdAt: now }), 0);
    assert.equal(await run(undefined), 0);
    const note = /async function notePasted\(\)[\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.doesNotMatch(note, /\.text\b/);
    assert.match(script, /if \(payload\?\.reason === 'saved'\) void notePasted\(\);/);
  });

  it('the provider card sits at the foot of the sidebar, after Configurações, and hides in the icon rail', () => {
    const sidebar = html.slice(html.indexOf('<nav class="sidebar"'), html.indexOf('</nav>', html.indexOf('nav-footer')));
    assert.ok(sidebar.indexOf('nav-footer') < sidebar.indexOf('class="sidebar-status"'));
    assert.match(sidebar, /<span class="badge" id="sidebar-status-badge" data-dot><\/span>/);
    const rail = /@container \(max-width: 160px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    assert.match(rail, /\.sidebar-status\s*\{\s*display: none;/);
  });
});

// Brief of 14/dez/2026 (phase 3): the mascot Teclinha on the screens — in "Pronto para ditar" with the state the window
// knows, and in the truly empty Histórico and Dicionário. Never on each entry, never as the only sign of a state.
describe('the mascot on the screens (brief of 14/dez/2026)', () => {
  const MASCOT_DIR = path.join(__dirname, '..', '..', 'src', 'renderer', 'mascot');

  it('"Pronto para ditar" shows the mascot at 64 px from a 2× picture, decorative, in the place of the mic circle', () => {
    const hero = html.slice(html.indexOf('id="home-state-card"'), html.indexOf('</article>', html.indexOf('id="home-state-card"')));
    assert.match(hero, /<img class="mascot" id="home-mascot" src="\.\.\/mascot\/pronto-128\.png" alt="" width="64" height="64" \/>/);
    assert.doesNotMatch(html + css, /hero-icon/);
    assert.match(css, /\.mascot\s*\{[^}]*width: 64px;[^}]*height: 64px;/);
    // Victor's pictures are not on a grid: nearest-neighbour would make them jagged.
    assert.doesNotMatch(css, /image-rendering/);
  });

  it('its picture follows the chip: only states the window receives, each one a real file, no "transcrevendo"', () => {
    const map = scriptConst('MASCOT_OF_CHIP') as Record<string, string>;
    assert.deepEqual(Object.keys(map).sort(), ['error', 'listening', 'pasted', 'ready', 'warning']);
    for (const name of Object.values(map)) assert.ok(existsSync(path.join(MASCOT_DIR, name)), name);
    assert.ok(!Object.values(map).some((name) => name.startsWith('transcrevendo')));
  });

  it('the empty Histórico and Dicionário: mascot, title and one line, one shared block; the other states keep their sentence', () => {
    for (const id of ['history-empty', 'dictionary-empty']) {
      const at = html.indexOf(`id="${id}"`);
      const block = html.slice(at, html.indexOf('</div>', at));
      assert.match(html.slice(at - 40, at), /<div class="empty-state" $/, id);
      assert.match(block, /<img class="mascot" src="\.\.\/mascot\/pronto-128\.png" alt="" width="64" height="64" \/>/, id);
      assert.match(block, /<p class="empty-title" data-text="\w+\.emptyTitle"><\/p>/, id);
    }
    const render = /function renderHistory\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(render, /const empty = result\.status === 'ok' && historyEntries\.length === 0 && !historyQuery;/);
    assert.match(render, /else if \(historyEntries\.length === 0 && historyQuery\) stateText = s\.history\.noResults;/);
    assert.match(script, /byId\('dictionary-empty'\)\.hidden = !usable \|\| dictionaryTerms\.length > 0;/);
    // "Ditados recentes" on Início keeps its sentence, without the mascot.
    assert.match(script, /else if \(recent\.entries\.length === 0\) stateText = s\.history\.empty;/);
    const s = mainWindowStrings('win32');
    assert.equal(s.history.emptyTitle, 'Ainda não há transcrições.');
    assert.equal(s.history.emptyText, 'Segure {tecla} e comece a falar.');
    assert.equal(s.dictionary.emptyTitle, 'Seu jeito de falar, suas palavras.');
    assert.equal(s.home.subtitle, 'Suas palavras, seu ritmo.');
  });

  it('scroll areas have discreet scrollbars, from the tokens', () => {
    assert.match(css, /\.history-detail\s*\{\s*scrollbar-color: var\(--ts-border-strong\) transparent;\s*scrollbar-width: thin;/);
  });
});

// Brief of 14/dez/2026 (phase 3, Configurações): one look for each kind of control and each kind of answer.
describe('Configurações standardized (brief of 14/dez/2026)', () => {
  it('every on/off preference is a switch; no plain checkbox is left', () => {
    const boxes = [...html.matchAll(/<input [^>]*type="checkbox"[^>]*>/g)].map((m) => m[0]);
    assert.ok(boxes.length >= 5);
    for (const box of boxes) assert.match(box, /role="switch"/, box);
  });

  it('the answer of an action: ok in the accent, error in the error colour, by data-tone', () => {
    const set = rendererFunction<(target: { textContent: string; dataset: Record<string, string> }, text: string, tone?: string) => void>('setMessage');
    const line = { textContent: '', dataset: {} as Record<string, string> };
    set(line, 'Chave salva', 'ok');
    assert.deepEqual([line.textContent, line.dataset.tone], ['Chave salva', 'ok']);
    set(line, 'Falhou', 'error');
    assert.equal(line.dataset.tone, 'error');
    set(line, '');
    assert.ok(!('tone' in line.dataset));
    assert.match(css, /\.message\[data-tone='ok'\]\s*\{\s*color: var\(--ts-accent\);/);
    for (const ok of ['s.keySaved', 's.keyRemoved', 's.settingsSaved', 'result.savedLabel ?? s.retention.saved']) {
      assert.ok(script.includes(`${ok}, 'ok')`), ok);
    }
  });

  it('a destructive action starts on an outline button; only the confirming one is destructive', () => {
    assert.match(html, /<button type="button" class="button button-outline" id="key-remove" data-text="keyRemove"><\/button>/);
    assert.match(html, /<button type="button" class="button button-destructive" id="key-confirm"/);
    assert.match(html, /<button type="button" class="button button-outline" id="history-clear">/);
    for (const id of ['history-confirm-ok', 'retention-confirm-ok']) assert.match(html, new RegExp(`class="button button-destructive" id="${id}"`), id);
  });
});

/** A `const NAME … = { … };` object literal of the script, evaluated (it holds only literals). */
function scriptConst(name: string): unknown {
  const literal = new RegExp(`^const ${name}[^=]*= (\\{[\\s\\S]*?^\\});`, 'm').exec(script)?.[1];
  assert.ok(literal, `const ${name} not found`);
  return new Function(`return ${literal};`)() as unknown;
}

// TEST-novo-5 — spec aparencia-personalizavel FR-UI-44, FR-UI-56, FR-UI-67 (crit. 3, 15): the copies in the classic
// script match src/shared/appearance.ts; the appearance goes on before #app shows; the latest answer wins.
describe('Aparência in the main window script (aparencia-personalizavel)', () => {
  it('the lists and the substitution table mirror shared/appearance.ts', () => {
    assert.deepEqual(scriptConst('APPEARANCE_LISTS'), APPEARANCE_VALUES);
    assert.deepEqual(scriptConst('PILL_METER_TO_WHITE'), PILL_METER_TO_WHITE);
    const mirrored = rendererFunction<typeof effectivePillMeter>('effectivePillMeter', { PILL_METER_TO_WHITE });
    for (const background of PILL_BACKGROUNDS) {
      for (const meter of PILL_METERS) assert.equal(mirrored(background, meter), effectivePillMeter(background, meter), `${meter} on ${background}`);
    }
  });

  it('the saved appearance goes on <html> before the window content shows, and app:status never changes it', () => {
    const init = script.slice(script.indexOf('async function init'));
    assert.ok(init.indexOf('fillAppearanceOptions(texts)') < init.indexOf('setDocumentAppearance(currentStatus.appearance)'));
    assert.ok(init.indexOf('setDocumentAppearance(currentStatus.appearance)') < init.indexOf("byId('app').hidden = false"));
    const onStatus = /bridge\.onStatus\(\(next\) => \{[\s\S]*?\}\);/.exec(init)?.[0] ?? '';
    assert.ok(onStatus.length > 0 && !onStatus.includes('Appearance'), onStatus);
  });

  it('the four window attributes go on <html> only; the pill attributes never do (FR-UI-51)', () => {
    const set = /function setDocumentAppearance\([\s\S]*?\r?\n\}\r?\n/.exec(script)?.[0] ?? '';
    for (const attr of ['accent', 'radius', 'fontScale', 'density']) assert.match(set, new RegExp(`root\\.dataset\\.${attr} = `));
    assert.doesNotMatch(script, /documentElement\.dataset\.pill|root\.dataset\.pill/);
  });

  function persistRig(answers: (() => Promise<unknown>)[]) {
    const shown: string[] = [];
    const messages: string[] = [];
    const persist = rendererFunction<(next: { accent: string }, previous: { accent: string }) => Promise<void>>(
      'persistAppearance',
      {
        bridge: { setAppearance: () => (answers.shift() ?? (() => Promise.resolve({ ok: true })))() },
        setDocumentAppearance: (a: { accent: string }) => shown.push(a.accent),
        setMessage: (_target: unknown, text: string) => messages.push(text),
        announce: () => undefined,
        texts: { appearance: { writeFailed: 'falhou' } },
        appearanceStatus: {},
      },
      'let appearanceRequest = 0;',
    );
    return { persist, shown, messages };
  }

  it('a failed write goes back to the appearance main kept and says so (FR-UI-55)', async () => {
    const r = persistRig([() => Promise.resolve({ ok: false, code: 'write_failed', appearance: { accent: 'teal' } })]);
    await r.persist({ accent: 'rosa' }, { accent: 'azul' });
    assert.deepEqual(r.shown, ['teal']);
    assert.deepEqual(r.messages, ['falhou']);
  });

  it('a refused request goes back to what was on screen before it (FR-UI-56)', async () => {
    const r = persistRig([() => Promise.reject(new Error('ipc_rejected'))]);
    await r.persist({ accent: 'rosa' }, { accent: 'azul' });
    assert.deepEqual(r.shown, ['azul']);
  });

  it('three fast changes: only the answer of the latest counts (crit. 15)', async () => {
    let failFirst: (value: unknown) => void = () => undefined;
    const r = persistRig([
      () => new Promise((resolve) => (failFirst = resolve)),
      () => Promise.reject(new Error('ipc_rejected')),
      () => Promise.resolve({ ok: true, appearance: { accent: 'violeta' } }),
    ]);
    const first = r.persist({ accent: 'azul' }, { accent: 'teal' });
    const second = r.persist({ accent: 'rosa' }, { accent: 'azul' });
    const third = r.persist({ accent: 'violeta' }, { accent: 'rosa' });
    failFirst({ ok: false, code: 'write_failed', appearance: { accent: 'teal' } });
    await Promise.all([first, second, third]);
    assert.deepEqual(r.shown, [], 'stale answers change nothing; the latest succeeded');
    assert.deepEqual(r.messages, []);
  });

  it('fontScale goes back to a number before appearance:set (main refuses "112")', () => {
    assert.match(script, /fontScale: Number\(v\('fontScale'\)\) as FontScale,/);
  });
});

// TEST-novo-7 — spec aparencia-personalizavel FR-UI-57…64, FR-UI-68 (crit. 16–21, 24, 25, 30): sub-pages and
// saving on change, read in the sources.
describe('Configurações in sub-pages, saved on change (aparencia-personalizavel)', () => {
  const subpage = (name: string) => {
    const at = html.indexOf(`data-subpage-panel="${name}"`);
    const next = html.indexOf('data-subpage-panel="', at + 1);
    return html.slice(at, next < 0 ? html.indexOf('</section>', at) : next);
  };

  it('four sub-pages, Geral first and the only one visible, each with its button in the sub-navigation', () => {
    const names = [...html.matchAll(/data-subpage-panel="(\w+)"/g)].map((m) => m[1]);
    assert.deepEqual(names, ['general', 'dictation', 'history', 'appearance']);
    assert.deepEqual([...html.matchAll(/data-subpage="(\w+)"/g)].map((m) => m[1]), names);
    assert.match(html, /<nav class="subnav" aria-labelledby="settings-title">/);
    assert.match(html, /data-subpage-panel="general">/);
    for (const name of names.slice(1)) assert.match(html, new RegExp(`data-subpage-panel="${name}" hidden>`));
    assert.match(script, /if \(button\.dataset\.subpage === name\) button\.setAttribute\('aria-current', 'page'\);/);
  });

  it('D7: each control in its sub-page', () => {
    for (const id of ['key-input', 'key-save', 'login-switch', 'theme-follow-system']) assert.ok(subpage('general').includes(`id="${id}"`), id);
    for (const id of ['f-hotkey', 'f-hold', 'f-max', 'f-language', 'f-model', 'f-pill', 'f-sounds', 'f-voice-commands', 'f-live-caption', 'prefs-mic', 'restart-banner']) {
      assert.ok(subpage('dictation').includes(`id="${id}"`), id);
    }
    assert.ok(subpage('history').includes('id="retention-form"'));
    for (const id of ['a-accent', 'a-radius', 'a-font-scale', 'a-density', 'a-pill-background', 'a-pill-meter', 'meter-white']) {
      assert.ok(subpage('appearance').includes(`id="${id}"`), id);
    }
  });

  it('entries: the sidebar opens Geral; the key entries Geral on the key field; "Abrir Configurações" Histórico', () => {
    assert.match(script, /if \(name === 'settings'\) \{\s*\/\/[^\n]*\n\s*showSubpage\('general'\);/);
    assert.match(script, /function openKeySettings\(\): void \{\s*showSection\('settings', false\);\s*keyInput\.focus\(\);/);
    assert.match(script, /function openRetentionSettings\(\): void \{\s*showSection\('settings'\);\s*showSubpage\('history'\);/);
    assert.match(script, /byId\('history-open-settings'\)\.addEventListener\('click', openRetentionSettings\);/);
    assert.match(script, /byId\('recent-open-settings'\)\.addEventListener\('click', openRetentionSettings\);/);
  });

  it('no "Salvar" button but "Salvar chave" (and "Adicionar" of Dicionário); preferences and retention save on change', () => {
    const buttons = [...html.matchAll(/<button type="submit"[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(buttons, [
      '<button type="submit" class="button button-primary" id="dictionary-add" data-text="dictionary.add" disabled>',
      '<button type="submit" class="button button-primary" id="key-save" data-text="keySave">',
    ]);
    assert.match(script, /byId<HTMLFormElement>\('prefs-form'\)\.addEventListener\('change', \(\) => void savePreferences\(\)\);/);
    assert.match(script, /byId<HTMLFormElement>\('retention-form'\)\.addEventListener\('change', \(\) => onRetentionChange\(\)\);/);
    assert.match(script, /loginSwitch\.addEventListener\('change', \(\) => void setLoginItem\(loginSwitch\.checked\)\);/);
  });

  it('a failed preferences write puts the saved values back; the latest answer per channel counts', () => {
    const save = /async function savePreferences\(\)[\s\S]*?\r?\n\}\r?\n/.exec(script)?.[0] ?? '';
    assert.match(save, /if \(request !== prefsRequest\) return;/);
    assert.match(save, /revertPreferences\(s\);/);
    const retention = /async function saveRetention\([\s\S]*?\r?\n\}\r?\n/.exec(script)?.[0] ?? '';
    assert.match(retention, /if \(request !== retentionRequest\) return;/);
  });

  it('retention order: "Nunca" < days < "Para sempre"; a shorter one waits for the confirmation (FR-UI-68)', () => {
    const rank = rendererFunction<(days: number | null) => number>('retentionRank');
    assert.ok(rank(0) < rank(1) && rank(7) < rank(90) && rank(3650) < rank(null));
    const change = /function onRetentionChange\(\)[\s\S]*?\r?\n\}\r?\n/.exec(script)?.[0] ?? '';
    const confirmAt = change.indexOf('openConfirm(retentionConfirm);');
    assert.ok(confirmAt > 0 && confirmAt < change.indexOf('void saveRetention(wanted)'), 'the confirmation comes before any save');
    assert.match(change, /if \(retentionRank\(wanted\) < retentionRank\(retentionSaved\)\) \{/);
    assert.match(html, /id="retention-confirm"[^>]*hidden>/);
  });

  it('cancelling the confirmation restores the saved retention and writes nothing', () => {
    let filled: unknown = 'not called';
    const confirm = { hidden: false };
    const cancel = rendererFunction<(focus?: boolean) => void>(
      'cancelRetentionShorten',
      {
        retentionConfirm: confirm,
        fillRetention: (days: unknown) => (filled = days),
        focusRetentionChoice: () => undefined,
      },
      'let retentionPending = 7; let retentionSaved = 90;',
    );
    cancel(true);
    assert.equal(confirm.hidden, true);
    assert.equal(filled, 90);
  });
});

// Sidebar header (Victor, 12/dez/2026; docs/DESIGN.md §6.5): the theme and sidebar toggles in the brand row; the
// sidebar collapses to an icon rail, kept in memory only (nothing in the browser, SDD §3.2).
describe('collapsible sidebar and the theme toggle in the brand row (docs/DESIGN.md §6.5)', () => {
  const brand = html.slice(html.indexOf('<div class="brand">'), html.indexOf('<ul class="nav-list">'));

  it('one theme toggle, in the brand row, before the sidebar toggle; Configurações stays at the bottom', () => {
    assert.equal([...html.matchAll(/id="theme-toggle"/g)].length, 1);
    assert.ok(brand.includes('id="theme-toggle"') && brand.indexOf('id="theme-toggle"') < brand.indexOf('id="sidebar-toggle"'));
    const footer = html.slice(html.indexOf('<ul class="nav-list nav-footer">'), html.indexOf('</nav>'));
    assert.match(footer, /data-section="settings"/);
    assert.ok(!footer.includes('theme-toggle'));
    assert.doesNotMatch(css, /nav-footer-row/);
  });

  // Brief of 14/dez/2026: "Touch Spea…" — the name was cut by the two 36 px toggles on the same row.
  it('the name is never cut: it never shrinks, and the two toggles (32 px) wrap to a row of their own when needed', () => {
    assert.match(css, /\.brand\s*\{[^}]*flex-wrap: wrap;/);
    const name = /\.brand-name\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
    assert.match(name, /flex: none;/);
    assert.doesNotMatch(name, /ellipsis|overflow/);
    assert.match(css, /\.brand-actions \.icon-button\s*\{\s*width: var\(--ts-control-sm\);\s*height: var\(--ts-control-sm\);/);
    assert.match(html, /<img class="brand-logo" src="\.\.\/mascot\/icone@2x\.png" alt="" width="32" height="32" \/>/);
  });

  it('the current item is a subtle accent fill with text and icon in the accent; the hover stays neutral', () => {
    assert.match(css, /\.nav-item\[aria-current='page'\]\s*\{\s*background: color-mix\(in srgb, var\(--ts-accent-fill\) 8%, var\(--ts-surface\)\);\s*color: var\(--ts-accent\);/);
    assert.match(css, /\.nav-item:hover\s*\{\s*background: color-mix\(in srgb, var\(--ts-hover\) 50%, var\(--ts-surface\)\);/);
  });

  it('the sidebar toggle starts expanded and carries the Lucide panel-left-close and menu, unmodified', () => {
    assert.match(brand, /<button type="button" class="icon-button" id="sidebar-toggle" aria-expanded="true">/);
    assert.ok(brand.includes('<svg id="sidebar-icon-close" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m16 15-3-3 3-3" /></svg>'));
    assert.ok(brand.includes('<svg id="sidebar-icon-open" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" hidden><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></svg>'));
  });

  it('collapsed: a rail as wide as one icon button; the labels hide by the sidebar width; the width slides', () => {
    assert.match(css, /\.app\s*\{[^}]*grid-template-columns: 256px minmax\(0, 1fr\);[^}]*transition: grid-template-columns /);
    assert.match(css, /\.app\.sidebar-collapsed\s*\{\s*grid-template-columns: calc\(var\(--ts-control-lg\) \+ 2 \* var\(--ts-space-3\) \+ 1px\) minmax\(0, 1fr\);/);
    assert.match(css, /\.sidebar\s*\{[^}]*container-type: inline-size;/);
    const rail = /@container \(max-width: 160px\) \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    assert.match(rail, /\.brand-logo,\s*\.brand-name,\s*\.nav-label\s*\{\s*display: none;/);
    assert.doesNotMatch(css + html + script, /nav-soon|navSoon/, 'the "em breve" badge is gone (no item has it)');
    assert.match(rail, /\.brand-actions\s*\{[^}]*flex-direction: column-reverse;/, 'the menu button on top, the theme under it');
    assert.doesNotMatch(rail, /aria-current|\.nav-icon/, 'the current item keeps its fill and accent icon');
  });

  it('nothing is kept in the browser: the state lives in memory and starts collapsed in a narrow window', () => {
    assert.doesNotMatch(script, /\b(?:localStorage|sessionStorage|indexedDB)\./);
    assert.match(script, /let sidebarCollapsed = window\.matchMedia\('\(max-width: 860px\)'\)\.matches;/);
    const init = script.slice(script.indexOf('async function init'));
    assert.ok(init.indexOf('renderSidebar();') >= 0 && init.indexOf('renderSidebar();') < init.indexOf("byId('app').hidden = false"));
  });

  function fakeElement(text = '') {
    const attrs = new Map<string, string>();
    const classes = new Set<string>();
    return {
      attrs,
      classes,
      textContent: text,
      set title(value: string) { attrs.set('title', value); },
      setAttribute: (name: string, value: string) => void attrs.set(name, value),
      removeAttribute: (name: string) => void attrs.delete(name),
      toggleAttribute: (name: string, on: boolean) => void (on ? attrs.set(name, '') : attrs.delete(name)),
      classList: { toggle: (name: string, on: boolean) => void (on ? classes.add(name) : classes.delete(name)) },
    };
  }

  function sidebarRig(collapsed: boolean) {
    const nav = (label: string) => {
      const parts: Record<string, unknown> = { '.nav-label': { textContent: label } };
      return Object.assign(fakeElement(), { querySelector: (selector: string) => parts[selector] ?? null });
    };
    const rig = {
      appRoot: fakeElement(),
      sidebarToggle: fakeElement(),
      sidebarIconClose: fakeElement(),
      sidebarIconOpen: fakeElement(),
      navButtons: [nav('Início'), nav('Dicionário')],
    };
    const texts = { sidebarCollapse: 'Recolher barra lateral', sidebarExpand: 'Abrir barra lateral' };
    rendererFunction<() => void>('renderSidebar', { ...rig, texts, sidebarCollapsed: collapsed })();
    return rig;
  }

  it('collapsed: aria-expanded false, "Abrir barra lateral", the menu icon, and each nav item named in aria-label and title', () => {
    const rig = sidebarRig(true);
    assert.ok(rig.appRoot.classes.has('sidebar-collapsed'));
    assert.equal(rig.sidebarToggle.attrs.get('aria-expanded'), 'false');
    assert.equal(rig.sidebarToggle.attrs.get('aria-label'), 'Abrir barra lateral');
    assert.equal(rig.sidebarToggle.attrs.get('title'), 'Abrir barra lateral');
    assert.ok(rig.sidebarIconClose.attrs.has('hidden') && !rig.sidebarIconOpen.attrs.has('hidden'));
    assert.equal(rig.navButtons[0]?.attrs.get('aria-label'), 'Início');
    assert.equal(rig.navButtons[1]?.attrs.get('aria-label'), 'Dicionário');
    assert.equal(rig.navButtons[1]?.attrs.get('title'), 'Dicionário', 'the native tooltip of the rail');
  });

  it('expanded: aria-expanded true, "Recolher barra lateral", the panel icon, and the visible labels name the items', () => {
    const rig = sidebarRig(false);
    assert.ok(!rig.appRoot.classes.has('sidebar-collapsed'));
    assert.equal(rig.sidebarToggle.attrs.get('aria-expanded'), 'true');
    assert.equal(rig.sidebarToggle.attrs.get('aria-label'), 'Recolher barra lateral');
    assert.ok(!rig.sidebarIconClose.attrs.has('hidden') && rig.sidebarIconOpen.attrs.has('hidden'));
    for (const button of rig.navButtons) assert.ok(!button.attrs.has('aria-label') && !button.attrs.has('title'));
  });

  it('the click flips the state and renders again, on the same button (the focus stays on it)', () => {
    assert.match(script, /sidebarToggle\.addEventListener\('click', \(\) => \{\s*sidebarCollapsed = !sidebarCollapsed;\s*renderSidebar\(\);\s*\}\);/);
  });
});
