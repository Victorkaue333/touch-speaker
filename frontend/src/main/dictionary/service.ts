// The personal dictionary in the main process (spec dicionario-pessoal §8, §10): owner of the in-memory cache — the
// pairs, the `prompt` and the compiled step, one immutable snapshot swapped whole on every add or delete — so a
// dictation never reads the database between the key release and the paste (NFR performance, TEST-046). The store
// is null when the database did not open (FR-VOCAB-11): then dictation goes on without replacements and without
// `prompt`. Never logs a term, the prompt or a piece of them: counts, codes and error names only (FR-VOCAB-27).
// No `electron` import (TEST-045).
import { randomUUID } from 'node:crypto';
import type { DictionaryAddResult, DictionaryDeleteResult, DictionaryListResult } from '../../shared/ipc';
import { historyErrorName } from '../history/service';
import { normalizeForSearch } from '../history/search';
import type { LogPort } from '../logger';
import { compileDictionary, type DictionaryResult } from './match';
import { buildPrompt } from './prompt';
import type { DictionaryRow, DictionaryStore } from './store';

export const MAX_TERMS = 200;
export const MAX_TERM_CHARS = 60;

/** What one dictation uses from start to end (FR-VOCAB-13): read once, never changes under it. */
export interface DictionarySnapshot {
  readonly prompt: string | null;
  readonly promptTerms: number;
  apply(text: string): DictionaryResult;
}

/** The session's door to the dictionary (SessionDeps.dictionary). */
export interface DictionaryPort {
  /** null = the dictionary is unavailable (no database). */
  current(): DictionarySnapshot | null;
  /** Groq refused the `prompt` and the redo without it worked: no `prompt` until the app restarts (FR-VOCAB-24). */
  refusePrompt(): void;
}

export type TermCheck =
  | { ok: true; heard: string; written: string; heardKey: string }
  | { ok: false; field: 'heard' | 'written' };

const CONTROL = /[\p{Cc}\u2028\u2029]/u;
const HEARD_CHARS = /^[\p{L}\p{N}\p{M} -]+$/u;

function fieldOk(value: string): boolean {
  const chars = [...value].length; // code points, the length() of SQLite (§9)
  return chars > 0 && chars <= MAX_TERM_CHARS && !CONTROL.test(value);
}

/**
 * FR-VOCAB-06 (D5, D9): both trimmed, 1 to 60 characters, no line break nor control; "quando ouvir" only letters,
 * digits, spaces and hyphens, with at least one letter or digit. "Escrever" takes any sign (".NET", "C++").
 */
export function checkTerm(heard: string, written: string): TermCheck {
  const h = heard.trim();
  const w = written.trim();
  const heardKey = normalizeForSearch(h);
  if (!fieldOk(h) || !HEARD_CHARS.test(h) || !heardKey) return { ok: false, field: 'heard' };
  if (!fieldOk(w)) return { ok: false, field: 'written' };
  return { ok: true, heard: h, written: w, heardKey };
}

export interface DictionaryServiceDeps {
  /** null = the database did not open (FR-VOCAB-11). */
  store: DictionaryStore | null;
  log: LogPort;
  now?: () => number;
  /** Tests only. */
  newId?: () => string;
}

export class DictionaryService implements DictionaryPort {
  private store: DictionaryStore | null;
  private terms: DictionaryRow[] = [];
  private snapshot: DictionarySnapshot = { prompt: null, promptTerms: 0, apply: (text) => ({ text, replaced: 0 }) };
  private promptRefused = false;
  private readonly now: () => number;
  private readonly newId: () => string;

  /** Loads the pairs into memory and logs dictionary_ready (FR-VOCAB-28). */
  constructor(private readonly deps: DictionaryServiceDeps) {
    this.store = deps.store;
    this.now = deps.now ?? Date.now;
    this.newId = deps.newId ?? randomUUID;
    if (!this.store) return;
    try {
      this.terms = this.store.list();
    } catch (err) {
      this.store = null;
      deps.log.warn('dictionary_unavailable', { name: historyErrorName(err) });
      return;
    }
    this.rebuild();
    deps.log.info('dictionary_ready', { terms: this.terms.length, prompt_terms: this.snapshot.promptTerms });
  }

  get available(): boolean {
    return this.store !== null;
  }

  // ---- DictionaryPort (the session) ---------------------------------------------------------------

  current(): DictionarySnapshot | null {
    if (!this.store) return null;
    return this.promptRefused ? { ...this.snapshot, prompt: null, promptTerms: 0 } : this.snapshot;
  }

  refusePrompt(): void {
    this.promptRefused = true;
  }

  // ---- dictionary:* -------------------------------------------------------------------------------

  /** From the cache: the database is read only at startup. */
  list(): DictionaryListResult {
    if (!this.store) return { status: 'unavailable', terms: [], max: MAX_TERMS };
    return { status: 'ok', terms: this.terms.map(({ id, heard, written }) => ({ id, heard, written })), max: MAX_TERMS };
  }

  add(heard: string, written: string): DictionaryAddResult {
    const store = this.store;
    if (!store) return { ok: false, code: 'unavailable' };
    const check = checkTerm(heard, written);
    if (!check.ok) {
      this.deps.log.info('dictionary_rejected', { code: 'invalid' });
      return { ok: false, code: 'invalid', field: check.field };
    }
    const row: DictionaryRow = { id: this.newId(), heard: check.heard, written: check.written, createdAt: new Date(this.now()).toISOString() };
    let outcome;
    try {
      outcome = store.add({ ...row, heardKey: check.heardKey }, MAX_TERMS);
    } catch (err) {
      this.deps.log.warn('dictionary_write_failed', { name: historyErrorName(err) });
      return { ok: false, code: 'write_failed' };
    }
    if (outcome !== 'added') {
      this.deps.log.info('dictionary_rejected', { code: outcome });
      return { ok: false, code: outcome };
    }
    this.terms = [row, ...this.terms];
    this.rebuild();
    this.deps.log.info('dictionary_added', { terms: this.terms.length });
    return { ok: true, term: { id: row.id, heard: row.heard, written: row.written }, count: this.terms.length };
  }

  remove(id: string): DictionaryDeleteResult {
    const store = this.store;
    if (!store) return { ok: false, code: 'unavailable' };
    let removed: boolean;
    try {
      removed = store.remove(id);
    } catch (err) {
      this.deps.log.warn('dictionary_write_failed', { name: historyErrorName(err) });
      return { ok: false, code: 'write_failed' };
    }
    if (!removed) return { ok: false, code: 'not_found' };
    this.terms = this.terms.filter((term) => term.id !== id);
    this.rebuild();
    this.deps.log.info('dictionary_deleted', { terms: this.terms.length });
    return { ok: true, count: this.terms.length };
  }

  private rebuild(): void {
    const prompt = buildPrompt(this.terms.map((term) => term.written));
    this.snapshot = Object.freeze({ prompt: prompt.prompt, promptTerms: prompt.terms, apply: compileDictionary(this.terms) });
  }
}
