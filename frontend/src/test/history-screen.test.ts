import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import type { HistoryListResult } from '../shared/ipc';
import { rendererFunction } from './renderer-source';

// Histórico screen script (spec docs/spec/features/historico.md §7, §7.1; FR-HIST-18): the reload that keeps the
// amount on screen (page by page, never past MAX_PAGE_SIZE per answer) and the focus after a delete. Code review
// of 18/out/2026; the TEST id is registered by the SDD.

const DIR = path.join(__dirname, '..', '..', 'src', 'renderer', 'main-window');
// CRLF → LF: the regexes below assume LF, and a checkout with core.autocrlf=true writes CRLF.
const script = readFileSync(path.join(DIR, 'main-window.ts'), 'utf8').replace(/\r\n/g, '\n');
const html = readFileSync(path.join(DIR, 'index.html'), 'utf8').replace(/\r\n/g, '\n');

type Page = (cursor: string | null, limit: number) => Promise<HistoryListResult>;
type Collect = (page: Page, wanted: number, current: () => boolean) => Promise<{ last: HistoryListResult; entries: { id: string }[] }>;

const collect = rendererFunction<Collect>('collectHistoryPages', { MAX_PAGE_SIZE: 100 });

/** A history of `total` entries behind history:list, the cursor being the index of the next one. */
function history(total: number, status: HistoryListResult['status'] = 'ok') {
  const calls: { cursor: string | null; limit: number }[] = [];
  const page: Page = async (cursor, limit) => {
    calls.push({ cursor, limit });
    assert.ok(limit >= 1 && limit <= 100, `limit ${limit} would be refused by main (ipc_rejected)`);
    const from = cursor === null ? 0 : Number(cursor);
    const ids = status === 'ok' ? Array.from({ length: Math.max(0, Math.min(limit, total - from)) }, (_, i) => `e${from + i}`) : [];
    const end = from + ids.length;
    return {
      status,
      entries: ids.map((id) => ({ id }) as HistoryListResult['entries'][number]),
      nextCursor: status === 'ok' && end < total ? String(end) : null,
      retentionLabel: '',
      unsavedCount: 0,
      unsavedLabel: null,
    };
  };
  return { page, calls };
}

describe('"keep" reload walks the pages up to the amount on screen (FR-HIST-18)', () => {
  it('150 shown of 230: 100 + 50, and the cursor still points past them', async () => {
    const h = history(230);
    const { last, entries } = await collect(h.page, 150, () => true);
    assert.deepEqual(h.calls, [
      { cursor: null, limit: 100 },
      { cursor: '100', limit: 50 },
    ]);
    assert.equal(entries.length, 150);
    assert.equal(new Set(entries.map((e) => e.id)).size, 150);
    assert.equal(last.nextCursor, '150');
  });

  it('a delete with 150 shown of exactly 150 left: the list keeps 149, not 100', async () => {
    const h = history(149);
    const { last, entries } = await collect(h.page, 150, () => true);
    assert.equal(entries.length, 149);
    assert.equal(last.nextCursor, null, '"Carregar mais" hides');
  });

  it('a first page is one call of the asked size', async () => {
    const h = history(230);
    const { entries } = await collect(h.page, 50, () => true);
    assert.deepEqual(h.calls, [{ cursor: null, limit: 50 }]);
    assert.equal(entries.length, 50);
  });

  it('stops when a newer request took over', async () => {
    const h = history(500);
    await collect(h.page, 400, () => false);
    assert.equal(h.calls.length, 1);
  });

  it('a page that is not ok ends the walk with that answer and no entries', async () => {
    const h = history(230, 'unavailable');
    const { last, entries } = await collect(h.page, 150, () => true);
    assert.deepEqual([last.status, entries.length, h.calls.length], ['unavailable', 0, 1]);
  });

  it('loadHistory uses the walk for "keep" and "fresh", and no longer caps at MAX_PAGE_SIZE', () => {
    assert.match(script, /const wanted = mode === 'keep' \? Math\.max\(PAGE_SIZE, historyShown\) : PAGE_SIZE;/);
    assert.match(script, /await collectHistoryPages\(page, wanted, current\)/);
    assert.doesNotMatch(script, /Math\.min\(MAX_PAGE_SIZE, Math\.max\(PAGE_SIZE, historyShown\)\)/);
  });
});

describe('focus after a delete (spec historico §7; WCAG 2.4.3)', () => {
  const target = rendererFunction<(before: string[], deletedId: string, after: string[]) => string | null>('focusTargetAfterDelete');

  it('the next entry, else the one before, else null (the section title)', () => {
    assert.equal(target(['a', 'b', 'c'], 'b', ['a', 'c']), 'c');
    assert.equal(target(['a', 'b', 'c'], 'a', ['b', 'c']), 'b');
    assert.equal(target(['a', 'b', 'c'], 'c', ['a', 'b']), 'b');
    assert.equal(target(['a'], 'a', []), null);
  });

  it('the entry now in the deleted one\'s place: pulled in from the next page, a new dictation on top, another gone', () => {
    assert.equal(target(['a', 'b', 'c'], 'c', ['a', 'b', 'x']), 'x');
    assert.equal(target(['a', 'b', 'c'], 'b', ['n', 'a', 'c']), 'c');
    assert.equal(target(['a', 'b', 'c', 'd'], 'b', ['a', 'd']), 'd');
    assert.equal(target(['a', 'b', 'c'], 'b', ['a']), 'a');
  });

  it('moves once a list fetched after the answer is drawn, to the delete button or #history-title', () => {
    const del = script.slice(script.indexOf('async function deleteEntry'), script.indexOf('function focusTargetAfterDelete'));
    assert.doesNotMatch(del, /historySearch\.focus\(\)/, 'no longer jumps to the search field');
    assert.match(del, /pendingDeleteFocus = \{ before, deletedId: id, fromRequest: historyRequest \+ 1 \};\s*reloadVisible\(\);/);
    assert.match(script, /renderHistory\(s, last\);\s*const focus = pendingDeleteFocus;\s*if \(focus && request >= focus\.fromRequest\)/);
    assert.match(script, /remove\.dataset\.entryId = entry\.id;/);
    assert.match(script, /\(target \?\? byId\('history-title'\)\)\.focus\(\);/);
    assert.match(html, /<h1 class="section-title" id="history-title" data-text="navHistory" tabindex="-1">/, 'a heading takes focus only with tabindex');
  });

  it('a focus the person moved meanwhile stays, and a stale target never fires on another screen or search', () => {
    assert.match(script, /function focusAfterDelete\(id: string \| null\): void \{\s*const active = document\.activeElement;\s*if \(active && active !== document\.body\) return;/);
    assert.match(script, /if \(mode === 'fresh'\) pendingDeleteFocus = null;/);
    const showSection = /function showSection\(name: SectionName, focusTitle = true\): void \{[\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(showSection, /pendingDeleteFocus = null;/);
  });
});

/** A button as deleteControls uses it: hidden, focus, click handlers. */
class FakeButton {
  hidden = false;
  type = '';
  dataset: Record<string, string> = {};
  label = '';
  attributes: Record<string, string> = {};
  private handlers: (() => void)[] = [];
  constructor(readonly className: string) {}
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  addEventListener(_type: string, run: () => void): void {
    this.handlers.push(run);
  }
  click(): void {
    for (const run of this.handlers) run();
  }
  focus(): void {
    focused = this;
  }
}
let focused: FakeButton | null = null;

describe('"Apagar" of one entry asks first, like "Apagar tudo" (UX review, Victor 10/dez/2026)', () => {
  function rig() {
    const deleted: string[] = [];
    // The controls live in confirmControls since 14/dez/2026, shared with Dicionário (brief: no duplicate).
    const confirmControls = rendererFunction<unknown>(
      'confirmControls',
      {
        element: (_tag: string, className: string, text?: string) => Object.assign(new FakeButton(className), { label: text ?? '' }),
        setButtonContent: (button: FakeButton, _icon: unknown, label: string) => {
          button.label = label;
        },
        ICONS: { trash: {} },
      },
      'let cancelEntryDelete = null;',
    );
    const controls = rendererFunction<(s: unknown, entry: unknown) => FakeButton[]>('deleteControls', {
      confirmControls,
      deleteEntry: async (_s: unknown, id: string) => {
        deleted.push(id);
      },
    });
    const s = { history: { remove: 'Apagar', cancel: 'Cancelar' } };
    return { deleted, make: (id: string) => controls(s, { id, deleteLabel: `Apagar ditado — ${id}` }) };
  }

  it('the first click only opens the confirmation; "Apagar" (destructive) deletes', () => {
    const r = rig();
    const [remove, cancel, confirm] = r.make('a') as [FakeButton, FakeButton, FakeButton];
    assert.deepEqual([remove.hidden, cancel.hidden, confirm.hidden], [false, true, true]);
    assert.equal(remove.dataset.entryId, 'a', 'focusAfterDelete still finds the entry by its "Apagar"');
    remove.click();
    assert.deepEqual(r.deleted, []);
    assert.deepEqual([remove.hidden, cancel.hidden, confirm.hidden], [true, false, false]);
    assert.equal(focused, cancel, 'the focus goes to "Cancelar", as in "Apagar tudo"');
    assert.match(confirm.className, /button-destructive/);
    assert.equal(confirm.attributes['aria-label'], 'Apagar ditado — a');
    confirm.click();
    assert.deepEqual(r.deleted, ['a']);
  });

  it('"Cancelar" undoes it and gives the focus back; opening another entry closes the first', () => {
    const r = rig();
    const [removeA, cancelA] = r.make('a') as [FakeButton, FakeButton, FakeButton];
    const [removeB, , confirmB] = r.make('b') as [FakeButton, FakeButton, FakeButton];
    removeA.click();
    cancelA.click();
    assert.deepEqual([removeA.hidden, cancelA.hidden], [false, true]);
    assert.equal(focused, removeA);
    removeA.click();
    removeB.click();
    assert.equal(removeA.hidden, false, 'one confirmation at a time');
    assert.equal(confirmB.hidden, false);
    assert.deepEqual(r.deleted, []);
  });

  it('a term of Dicionário asks the same way, through the same controls (D10)', () => {
    const dict = /function dictionaryDeleteControls\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(dict, /confirmControls\(label, s\.dictionary\.remove, s\.dictionary\.cancel, \(confirm\) => void deleteDictionaryTerm\(s, term\.id, confirm\)\)/);
    assert.match(dict, /remove\.dataset\.termId = term\.id;/);
    assert.equal([...script.matchAll(/'button button-destructive button-sm'/g)].length, 1, 'one place builds the destructive "Apagar"');
  });

  it('Esc undoes an open entry confirmation, and a section change or a redrawn list forgets it', () => {
    assert.match(script, /\} else if \(cancelEntryDelete\) \{\s*cancelEntryDelete\(\);/);
    assert.match(script, /cancelEntryDelete = null; \/\/ a redrawn list has no confirmation open/);
    const showSection = /function showSection\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(showSection, /cancelEntryDelete = null;/);
  });
});

describe('Histórico loading and load failure (UX review, Victor 10/dez/2026)', () => {
  it('says it is loading while nothing is on screen, and a failed list shows the error with "Tentar de novo"', () => {
    assert.match(script, /if \(mode !== 'more' && historyEntries\.length === 0\) showHistoryState\(s\.history\.loading\);/);
    assert.match(script, /showHistoryState\(s\.history\.loadFailed\);\s*byId\('history-retry'\)\.hidden = false;/);
    assert.match(html, /<button type="button" class="button button-outline button-center" id="history-retry" data-text="history\.retry" hidden>/);
  });

  it('a state drawn after a load hides "Tentar de novo" again', () => {
    const shown: Record<string, { hidden: boolean; textContent: string }> = {
      'history-state': { hidden: true, textContent: '' },
      'history-retry': { hidden: false, textContent: '' },
      'history-empty': { hidden: false, textContent: '' },
    };
    const show = rendererFunction<(text: string | null) => void>('showHistoryState', { byId: (id: string) => shown[id] });
    show('Carregando o histórico…');
    assert.deepEqual(shown['history-state'], { hidden: false, textContent: 'Carregando o histórico…' });
    assert.equal(shown['history-retry']?.hidden, true);
    assert.equal(shown['history-empty']?.hidden, true, 'the mascot never shows with "Carregando…"');
    show(null);
    assert.equal(shown['history-state']?.hidden, true);
  });
});

describe('section change moves the focus to the section title (WCAG 2.4.3), never at start', () => {
  it('every section title takes focus, the nav focuses it, init does not', () => {
    for (const id of ['home-title', 'history-title', 'dictionary-title', 'settings-title']) {
      assert.match(html, new RegExp(`<h1 class="section-title" id="${id}" data-text="\\w+" tabindex="-1">`), id);
    }
    const showSection = /function showSection\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(showSection, /if \(focusTitle\) panels\.find\(/);
    assert.match(showSection, /for \(const area of scrollAreas\) area\.scrollTop = 0;/);
    assert.match(script, /else showSection\('home', false\);/);
  });
});

// Master-detail Histórico (Victor, 14/dez/2026; docs/DESIGN.md §6.5): list and chosen dictation side by side when the
// window is at least 900px wide and there are entries; the layout of before otherwise.
describe('Histórico in master-detail when the window is wide', () => {
  const css = readFileSync(path.join(DIR, 'main-window.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

  it('the split needs the width and entries; narrow, both wrappers vanish and the list is the one of before', () => {
    assert.match(script, /const historySplitQuery = window\.matchMedia\('\(min-width: 900px\)'\);/);
    assert.match(script, /const split = historySplitQuery\.matches && historyEntries\.length > 0;/);
    assert.match(script, /currentList\.append\(split \? pickItem\(entry\) : entryItem\(s, entry, false\)\);/);
    assert.match(css, /\.history-split,\s*\.history-master\s*\{\s*display: contents;/);
    assert.match(css, /\.section\[data-split\] \.section-body\s*\{\s*overflow: hidden;/);
    assert.match(css, /\.section\[data-split\] \.history-split\s*\{[^}]*display: grid;/);
    assert.match(css, /\.section\[data-split\] \.history-master\s*\{[^}]*overflow-y: auto;/);
    assert.match(css, /\.history-detail\s*\{[^}]*overflow-y: auto;/);
    // Both columns are scroll areas a new section starts at the top of.
    assert.match(script, /querySelectorAll<HTMLElement>\('\.section-body, \.subpage, \.history-master, \.history-detail'\)/);
    const body = html.slice(html.indexOf('<div class="section-body">', html.indexOf('data-panel="history"')));
    assert.ok(body.indexOf('id="history-list"') < body.indexOf('id="history-detail"'));
    assert.match(html, /<section class="history-detail" id="history-detail" aria-labelledby="history-detail-day" hidden>/);
  });

  it('a row is a button with the entry id, so the focus after a delete lands on the row in its place', () => {
    const pick = /function pickItem\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(pick, /pick\.type = 'button';/);
    assert.match(pick, /pick\.dataset\.entryId = entry\.id;/);
    assert.match(pick, /pick\.setAttribute\('aria-current', 'true'\)/);
    assert.match(pick, /pick\.addEventListener\('click', \(\) => selectEntry\(entry\.id\)\);/);
    // One tab stop in the list: Tab goes from the chosen row straight to the detail's Copiar.
    assert.match(pick, /pick\.tabIndex = entry\.id === selectedEntryId \? 0 : -1;/);
    assert.match(script, /pick\.tabIndex = pick\.dataset\.entryId === id \? 0 : -1;/);
  });

  it('the choice passes to the entry in the place of one gone, the same rule as the focus; a new search starts on the first', () => {
    assert.match(script, /selectedEntryId = focusTargetAfterDelete\(drawnEntryIds, selectedEntryId \?\? '', ids\);/);
    const target = rendererFunction<(before: string[], gone: string, after: string[]) => string | null>('focusTargetAfterDelete');
    assert.equal(target(['a', 'b', 'c'], 'b', ['a', 'c']), 'c');
    assert.equal(target(['a', 'b'], 'b', ['x', 'y']), 'x');
    assert.equal(target([], '', ['a']), 'a');
  });

  it('the detail shows the chosen entry with Copiar and Apagar (asking first); choosing another closes that confirmation', () => {
    const detail = /function renderHistoryDetail\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(detail, /replaceChildren\(\.\.\.\(entry \? \[entryItem\(s, entry, false\)\] : \[\]\)\)/);
    assert.match(detail, /detail\.hidden = !entry;/);
    const select = /function selectEntry\([\s\S]*?\n\}\n/.exec(script)?.[0] ?? '';
    assert.match(select, /cancelEntryDelete = null;/);
  });

  it('Up and Down move the focus and the choice along the rows', () => {
    assert.match(script, /if \(event\.key !== 'ArrowDown' && event\.key !== 'ArrowUp'\) return;/);
    assert.match(script, /next\.focus\(\);\s*selectEntry\(next\.dataset\.entryId\);/);
  });
});
