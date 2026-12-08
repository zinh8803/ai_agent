import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import * as sqliteVec from 'sqlite-vec';
import { type Logger, NoopLogger, type StorageRepositories, nowIso } from '@zinh8803/shared';
import { ALL_MIGRATIONS } from './migrations/0001_initial.js';
import { documentFingerprint } from './document-fingerprint.js';
import { createSqliteRepositories } from './repositories.js';

export interface SqliteDatabaseOptions {
  /** Absolute file path or ':memory:' for isolated tests */
  dbPath: string;
  /** Disable loading sqlite-vec native extension (e.g. to force JS cosine fallback in tests) */
  disableNativeVec?: boolean;
  logger?: Logger;
}

export class SqliteDatabaseManager {
  public readonly db: Database.Database;
  public readonly repositories: StorageRepositories;
  public readonly nativeVecLoaded: boolean;
  private readonly logger: Logger;

  constructor(options: SqliteDatabaseOptions) {
    this.logger = options.logger ?? new NoopLogger();

    if (options.dbPath !== ':memory:') {
      const dir = path.dirname(path.resolve(options.dbPath));
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(options.dbPath);
    try {
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('busy_timeout = 5000');

      let vecLoaded = false;
      if (!options.disableNativeVec) {
        try {
          sqliteVec.load(this.db);
          vecLoaded = true;
        } catch (err) {
          this.logger.warn(
            'sqlite-vec native extension could not be loaded; using JS cosine fallback',
            { error: err instanceof Error ? err.message : String(err) }
          );
        }
      }
      this.nativeVecLoaded = vecLoaded;

      // SQLite invokes this row-by-row during the one-time legacy backfill.
      this.db.function('lka_document_fingerprint', { deterministic: true }, (text: unknown) => documentFingerprint(typeof text === 'string' ? text : ''));
      this.runMigrations();
      this.repositories = createSqliteRepositories(this.db, this.nativeVecLoaded);
    } catch (error) {
      this.close();
      throw error;
    }
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        applied_at TEXT NOT NULL
      );
    `);

    const appliedRows = this.db
      .prepare('SELECT id FROM schema_migrations ORDER BY id ASC')
      .all() as Array<{ id: number }>;
    const appliedIds = new Set(appliedRows.map((r) => r.id));

    for (const migration of ALL_MIGRATIONS) {
      if (appliedIds.has(migration.id)) {
        continue;
      }

      this.logger.info(`Applying database migration ${migration.name}`);
      const applyTx = this.db.transaction(() => {
        // Another process may have migrated after the initial snapshot. Check
        // again while holding the write lock before executing non-idempotent DDL.
        if (this.db.prepare('SELECT 1 FROM schema_migrations WHERE id = ?').get(migration.id)) {
          return;
        }
        this.db.exec(migration.sql);
        this.db
          .prepare('INSERT INTO schema_migrations (id, name, applied_at) VALUES (?, ?, ?)')
          .run(migration.id, migration.name, nowIso());
      });
      applyTx.immediate();
    }
  }

  public async backupTo(destinationPath: string): Promise<void> {
    const resolved = path.resolve(destinationPath);
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
    await this.db.backup(resolved);
  }

  public close(): void {
    if (this.db.open) {
      this.db.close();
    }
  }
}
