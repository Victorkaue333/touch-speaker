import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { checkTerm, DictionaryService, MAX_TERMS } from '../main/dictionary/service';
import type { DictionaryStore } from '../main/dictionary/store';
import { readMigrations } from '../main/history/migrations';
import { type HistoryStore, openSqliteHistory } from '../main/history/store';
import { MIGRATIONS_DIR, RecordingLog } from './history-fakes';

// TEST-045 — spec docs/spec/features/dicionario-pessoal.md §9 (FR-VOCAB-05…08, 10…13, 28, 29; criteria 3, 4, 5, 9, 25,
// 26) and docs/spec/features/dicionario-dados-v1.md. Real SQLite (node:sqlite, ADR-09) on a temporary folder — never
// the user's LOCALAPPDATA. Synthetic terms only.

const NOW = Date.parse('2026-12-14T12:00:00.000Z');
const nowIso = () => new Date(NOW).toISOString();

let dir = '';
const dbFile = () => path.join(dir, 'touch-speaker.db');
const open = () => openSqliteHistory({ file: dbFile(), dir, migrations: readMigrations(MIGRATIONS_DIR), nowIso });

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-dictionary-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function service(store: HistoryStore | null, log = new RecordingLog()) {
  let clock = NOW;
  const dictionary = new DictionaryService({ store: store?.dictionary ?? null, log, now: () => (clock += 1) });
  return { dictionary, log };
}

describe('migration 0002 (dicionario-dados-v1)', () => {
  it('on a clean database: dictionary_terms with the five columns of §9, version 2', () => {
    const store = open();
    assert.equal(store.schemaVersion, 2);
    store.close();
    const db = new DatabaseSync(dbFile());
    const columns = (db.prepare('PRAGMA table_info(dictionary_terms)').all() as { name: string }[]).map((c) => c.name);
    assert.deepEqual(columns, ['id', 'heard', 'heard_key', 'written', 'created_at']);
    const versions = (db.prepare('SELECT version FROM schema_migrations ORDER BY version').all() as { version: number }[]).map((r) => r.version);
    assert.deepEqual(versions, [1, 2]);
    db.close();
  });

  it('on a database with 0001 and dictations: goes to version 2, the dictations stay (crit. 25)', () => {
    const v1 = openSqliteHistory({ file: dbFile(), dir, migrations: readMigrations(MIGRATIONS_DIR).filter((m) => m.version === 1), nowIso });
    v1.save({ id: randomUUID(), createdAt: nowIso(), text: 'ditado antigo', audioMs: 1000, status: 'inserted' }, { kind: 'none' });
    assert.equal(v1.schemaVersion, 1);
    v1.close();
    const v2 = open();
    assert.equal(v2.schemaVersion, 2);
    assert.equal(v2.count(), 1);
    const log = new RecordingLog();
    service(v2, log);
    assert.deepEqual(log.lines.find((l) => l.event === 'dictionary_ready')?.fields, { terms: 0, prompt_terms: 0 });
    v2.close();
  });

  it('UNIQUE heard_key and the CHECKs of the table', () => {
    const store = open();
    store.close();
    const db = new DatabaseSync(dbFile());
    const insert = db.prepare('INSERT INTO dictionary_terms (id, heard, heard_key, written, created_at) VALUES (?, ?, ?, ?, ?)');
    insert.run(randomUUID(), 'a', 'a', 'A', nowIso());
    assert.throws(() => insert.run(randomUUID(), 'A', 'a', 'B', nowIso()));
    assert.throws(() => insert.run(randomUUID(), '', 'b', 'B', nowIso()));
    assert.throws(() => insert.run(randomUUID(), 'c', 'c', '', nowIso()));
    db.close();
  });
});

describe('checkTerm (FR-VOCAB-06, crit. 3)', () => {
  it('trims; 1 to 60 characters; "quando ouvir" only letters, digits, spaces and hyphens', () => {
    assert.deepEqual(checkTerm('  vê esse code ', ' VS Code '), { ok: true, heard: 'vê esse code', written: 'VS Code', heardKey: 've esse code' });
    assert.ok(checkTerm('c mais mais', 'C++').ok, 'the written form takes any sign');
    assert.ok(checkTerm('dois-pontos', '2.0').ok);
    assert.ok(checkTerm('é'.repeat(60), 'x').ok, '60 code points');
    for (const heard of ['', '   ', 'x'.repeat(61), 'c++', '.net', '?!', 'linha\nquebrada', 'tab\tx', '-']) {
      assert.deepEqual(checkTerm(heard, 'ok'), { ok: false, field: 'heard' }, JSON.stringify(heard));
    }
    for (const written of ['', '  ', 'y'.repeat(61), 'a\nb', 'a\u0007b']) {
      assert.deepEqual(checkTerm('ok', written), { ok: false, field: 'written' }, JSON.stringify(written));
    }
  });
});

describe('DictionaryService on SQLite (TEST-045)', () => {
  it('add: newest first, counted, in the snapshot at once; the log has counts only (FR-VOCAB-05, 13, 27)', () => {
    const store = open();
    const { dictionary, log } = service(store);
    const before = dictionary.current();
    assert.deepEqual(before && { prompt: before.prompt, promptTerms: before.promptTerms }, { prompt: null, promptTerms: 0 });
    const first = dictionary.add('vê esse code', 'VS Code');
    const second = dictionary.add('uísper', 'Zebrawhisper');
    assert.ok(first.ok && second.ok);
    assert.equal(second.count, 2);
    assert.deepEqual(
      dictionary.list().terms.map((t) => t.written),
      ['Zebrawhisper', 'VS Code'],
    );
    const snapshot = dictionary.current();
    assert.equal(snapshot?.prompt, 'VS Code, Zebrawhisper');
    assert.equal(snapshot?.promptTerms, 2);
    assert.deepEqual(snapshot?.apply('abre o vê esse code'), { text: 'abre o VS Code', replaced: 1 });
    assert.equal(before?.apply('abre o vê esse code').text, 'abre o vê esse code', 'an old snapshot does not change');
    assert.deepEqual(log.events().filter((e) => e.startsWith('dictionary_')), ['dictionary_ready', 'dictionary_added', 'dictionary_added']);
    for (const word of ['Zebrawhisper', 'uísper', 'VS Code', 'esse code']) assert.ok(!log.dump().includes(word), word);
    store.close();
  });

  it('the pairs come back after reopening, newest first (FR-VOCAB-28)', () => {
    const store = open();
    const { dictionary } = service(store);
    dictionary.add('um', 'Um');
    dictionary.add('dois', 'Dois');
    store.close();
    const again = open();
    const log = new RecordingLog();
    const reopened = service(again, log).dictionary;
    assert.deepEqual(reopened.list().terms.map((t) => t.heard), ['dois', 'um']);
    assert.deepEqual(log.lines.find((l) => l.event === 'dictionary_ready')?.fields, { terms: 2, prompt_terms: 2 });
    again.close();
  });

  it('invalid and duplicate: nothing written, dictionary_rejected with the code (crit. 3, 4)', () => {
    const store = open();
    const { dictionary, log } = service(store);
    assert.ok(dictionary.add('vê esse code', 'VS Code').ok);
    assert.deepEqual(dictionary.add('c++', 'C++'), { ok: false, code: 'invalid', field: 'heard' });
    assert.deepEqual(dictionary.add('VE ESSE CODE', 'Outro'), { ok: false, code: 'duplicate' });
    assert.deepEqual(dictionary.add('ve esse code', 'Outro'), { ok: false, code: 'duplicate' });
    assert.equal(dictionary.list().terms.length, 1);
    assert.deepEqual(
      log.lines.filter((l) => l.event === 'dictionary_rejected').map((l) => l.fields.code),
      ['invalid', 'duplicate', 'duplicate'],
    );
    store.close();
  });

  it('200 terms: limit_reached, checked inside the transaction (crit. 5)', () => {
    const store = open();
    const { dictionary } = service(store);
    for (let i = 0; i < MAX_TERMS - 1; i++) assert.ok(dictionary.add(`termo ${i}`, `T${i}`).ok);
    // A second service on the same store: its cache says 199, so only the database can refuse the 201st.
    const other = service(store).dictionary;
    assert.ok(other.add('ultimo', 'Último').ok);
    assert.deepEqual(dictionary.add('mais um', 'X'), { ok: false, code: 'limit_reached' });
    store.close();
    const db = new DatabaseSync(dbFile());
    assert.equal(Number((db.prepare('SELECT COUNT(*) AS n FROM dictionary_terms').get() as { n: number }).n), MAX_TERMS);
    db.close();
  });

  it('delete: gone from the database, the cache and the snapshot; a second delete is not_found (FR-VOCAB-10)', () => {
    const store = open();
    const { dictionary, log } = service(store);
    const added = dictionary.add('uísper', 'Whisper');
    assert.ok(added.ok);
    assert.deepEqual(dictionary.remove(added.term.id), { ok: true, count: 0 });
    assert.deepEqual(dictionary.remove(added.term.id), { ok: false, code: 'not_found' });
    assert.equal(dictionary.current()?.prompt, null);
    assert.equal(dictionary.current()?.apply('uísper').text, 'uísper');
    assert.deepEqual(log.lines.find((l) => l.event === 'dictionary_deleted')?.fields, { terms: 0 });
    store.close();
    const db = new DatabaseSync(dbFile());
    assert.equal(db.prepare('SELECT 1 FROM dictionary_terms').get(), undefined);
    db.close();
  });

  it('purge, "Nunca guardar" and "Apagar tudo" of the history keep the dictionary (FR-VOCAB-29, crit. 26)', () => {
    const store = open();
    const { dictionary } = service(store);
    dictionary.add('groque', 'Groq');
    store.save({ id: randomUUID(), createdAt: '2020-01-01T00:00:00.000Z', text: 'velho', audioMs: 1, status: 'inserted' }, { kind: 'none' });
    store.purge({ kind: 'all' });
    store.purge({ kind: 'before', iso: nowIso() });
    store.clear();
    assert.equal(store.count(), 0);
    assert.equal(store.dictionary?.list().length, 1);
    store.close();
  });

  it('a failing write: write_failed, the cache as it was, dictionary_write_failed with the name only (crit. 9)', () => {
    const store = open();
    const real = store.dictionary as DictionaryStore;
    const sqliteError = () => Object.assign(new Error('database or disk is full'), { code: 'ERR_SQLITE_ERROR', errcode: 13 });
    const failing: DictionaryStore = {
      list: () => real.list(),
      add: () => {
        throw sqliteError();
      },
      remove: () => {
        throw sqliteError();
      },
    };
    real.add({ id: randomUUID(), heard: 'um', heardKey: 'um', written: 'Um', createdAt: nowIso() }, MAX_TERMS);
    const log = new RecordingLog();
    const dictionary = new DictionaryService({ store: failing, log, now: () => NOW });
    assert.deepEqual(dictionary.add('dois', 'Dois'), { ok: false, code: 'write_failed' });
    const id = dictionary.list().terms[0]?.id ?? '';
    assert.deepEqual(dictionary.remove(id), { ok: false, code: 'write_failed' });
    assert.equal(dictionary.list().terms.length, 1);
    assert.deepEqual(
      log.lines.filter((l) => l.event === 'dictionary_write_failed').map((l) => l.fields),
      [{ name: 'SQLITE_13' }, { name: 'SQLITE_13' }],
    );
    store.close();
  });

  it('no database: unavailable everywhere, no snapshot, nothing logged as ready (FR-VOCAB-11)', () => {
    const { dictionary, log } = service(null);
    assert.equal(dictionary.current(), null);
    assert.deepEqual(dictionary.list(), { status: 'unavailable', terms: [], max: MAX_TERMS });
    assert.deepEqual(dictionary.add('um', 'Um'), { ok: false, code: 'unavailable' });
    assert.deepEqual(dictionary.remove(randomUUID()), { ok: false, code: 'unavailable' });
    assert.deepEqual(log.events(), []);
  });

  it('refusePrompt: no prompt until restart, the replacements go on (FR-VOCAB-24)', () => {
    const store = open();
    const { dictionary } = service(store);
    dictionary.add('groque', 'Groq');
    dictionary.refusePrompt();
    dictionary.add('uísper', 'Whisper');
    const snapshot = dictionary.current();
    assert.equal(snapshot?.prompt, null);
    assert.equal(snapshot?.promptTerms, 0);
    assert.equal(snapshot?.apply('groque e uísper').text, 'Groq e Whisper');
    store.close();
  });
});
