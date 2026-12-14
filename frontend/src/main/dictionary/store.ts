// The SQL of dictionary_terms (spec dicionario-pessoal §9, spec dicionario-dados-v1), on the same connection the
// history opened (history/store.ts creates it there: one database, one connection, ADR-09). With history/store.ts and
// history/migrations.ts, the only files that touch the driver — and only through its types. Never logs.
import type { DatabaseSync, StatementSync } from 'node:sqlite';

/** One pair, as listed (newest first). */
export interface DictionaryRow {
  id: string;
  heard: string;
  written: string;
  createdAt: string;
}

export type DictionaryInsert = 'added' | 'duplicate' | 'limit_reached';

export interface DictionaryStore {
  /** Every pair, newest first (created_at DESC, id DESC). */
  list(): DictionaryRow[];
  /** In one transaction: a heard_key already there → duplicate; `max` pairs already → limit_reached. */
  add(row: DictionaryRow & { heardKey: string }, max: number): DictionaryInsert;
  remove(id: string): boolean;
}

export class SqliteDictionaryStore implements DictionaryStore {
  private readonly all: StatementSync;
  private readonly byKey: StatementSync;
  private readonly countAll: StatementSync;
  private readonly insert: StatementSync;
  private readonly deleteOne: StatementSync;

  constructor(private readonly db: DatabaseSync) {
    this.all = db.prepare('SELECT id, heard, written, created_at FROM dictionary_terms ORDER BY created_at DESC, id DESC');
    this.byKey = db.prepare('SELECT 1 AS found FROM dictionary_terms WHERE heard_key = ?');
    this.countAll = db.prepare('SELECT COUNT(*) AS n FROM dictionary_terms');
    this.insert = db.prepare(
      'INSERT INTO dictionary_terms (id, heard, heard_key, written, created_at) VALUES (:id, :heard, :heardKey, :written, :createdAt)',
    );
    this.deleteOne = db.prepare('DELETE FROM dictionary_terms WHERE id = ?');
  }

  list(): DictionaryRow[] {
    const rows = this.all.all() as unknown as { id: string; heard: string; written: string; created_at: string }[];
    return rows.map((r) => ({ id: r.id, heard: r.heard, written: r.written, createdAt: r.created_at }));
  }

  add(row: DictionaryRow & { heardKey: string }, max: number): DictionaryInsert {
    // BEGIN IMMEDIATE: the count and the insert see the same table, so two quick adds never pass the limit (FR-VOCAB-08).
    this.db.exec('BEGIN IMMEDIATE');
    try {
      let outcome: DictionaryInsert = 'added';
      if (this.byKey.get(row.heardKey)) outcome = 'duplicate';
      else if (Number((this.countAll.get() as { n: number | bigint }).n) >= max) outcome = 'limit_reached';
      else this.insert.run({ id: row.id, heard: row.heard, heardKey: row.heardKey, written: row.written, createdAt: row.createdAt });
      this.db.exec('COMMIT');
      return outcome;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  remove(id: string): boolean {
    const removed = Number(this.deleteOne.run(id).changes) > 0;
    // secure_delete zeroes the freed bytes; the checkpoint takes the old page out of the WAL (§9 "Exclusão").
    if (removed) this.db.prepare('PRAGMA wal_checkpoint(TRUNCATE)').get();
    return removed;
  }
}
