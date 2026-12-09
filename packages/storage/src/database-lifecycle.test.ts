import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { NoopLogger } from '@zinh8803/shared';
import { expect, it, vi } from 'vitest';
import { SqliteDatabaseManager } from './database.js';

it('rechecks migrations after another connection advances the schema', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-migration-race-'));
  const dbPath = path.join(dir, 'shared.sqlite');
  const logger = new NoopLogger();
  let advanced = false;
  let first: SqliteDatabaseManager | undefined;
  // Force the competing connection into the exact stale-snapshot window.
  vi.spyOn(logger, 'info').mockImplementation(() => {
    if (advanced) return;
    advanced = true;
    const second = new SqliteDatabaseManager({ dbPath });
    second.repositories.knowledgeBases.create({ name: 'Preserved by migration' });
    second.close();
  });
  const exec = vi.spyOn(Database.prototype, 'exec');
  try {
    first = new SqliteDatabaseManager({ dbPath, logger });
    expect(advanced).toBe(true);
    expect(first.repositories.knowledgeBases.list()[0]?.name).toBe('Preserved by migration');
    const counts = first.db.prepare('SELECT id, count(*) AS count FROM schema_migrations GROUP BY id').all();
    expect(counts).toHaveLength(5);
    expect(counts.every(row => (row as { count: number }).count === 1)).toBe(true);
  } finally {
    first?.close();
    for (const db of exec.mock.contexts) if (db.open) db.close();
    exec.mockRestore();
    await fs.rm(dir, { recursive: true, force: true });
  }
});

it('closes the native database when initialization throws', () => {
  const logger = new NoopLogger();
  vi.spyOn(logger, 'info').mockImplementation(() => { throw new Error('initialization failed'); });
  const exec = vi.spyOn(Database.prototype, 'exec');
  try {
    expect(() => new SqliteDatabaseManager({ dbPath: ':memory:', logger })).toThrow('initialization failed');
    expect(exec.mock.contexts.length).toBeGreaterThan(0);
    expect(exec.mock.contexts[0]?.open).toBe(false);
  } finally {
    for (const db of exec.mock.contexts) if (db.open) db.close();
    exec.mockRestore();
  }
});
