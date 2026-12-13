import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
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
    assert.equal(selects.length, 9);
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
    for (const id of ['f-hotkey', 'f-hold', 'f-max', 'f-language', 'f-model', 'f-pill', 'f-sounds', 'prefs-mic', 'restart-banner']) {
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

  it('no "Salvar" button but "Salvar chave"; preferences and retention save on change', () => {
    const buttons = [...html.matchAll(/<button type="submit"[^>]*>/g)].map((m) => m[0]);
    assert.deepEqual(buttons, ['<button type="submit" class="button button-primary" id="key-save" data-text="keySave">']);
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
    const confirmAt = change.indexOf('retentionConfirm.hidden = false;');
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
