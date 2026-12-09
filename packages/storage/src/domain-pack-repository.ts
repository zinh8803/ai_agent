import type Database from 'better-sqlite3';
import {
  generateId,
  nowIso,
  type DomainPackRepository,
  type DomainPackManifest,
  type InstalledDomainPack
} from '@zinh8803/shared';

interface Row {
  id: string;
  manifest_json: string;
  knowledge_base_id: string | null;
  agent_id: string | null;
  installed_at: string;
}
const map = (row: Row): InstalledDomainPack => ({
  id: row.id,
  manifest: JSON.parse(row.manifest_json) as DomainPackManifest,
  knowledgeBaseId: row.knowledge_base_id,
  agentId: row.agent_id,
  installedAt: row.installed_at
});
const columns = 'id, manifest_json, knowledge_base_id, agent_id, installed_at';
export class SqliteDomainPackRepository implements DomainPackRepository {
  constructor(private readonly db: Database.Database) {}
  list(): InstalledDomainPack[] {
    return (
      this.db
        .prepare(`SELECT ${columns} FROM domain_packs ORDER BY installed_at, rowid`)
        .all() as Row[]
    ).map(map);
  }
  findById(id: string): InstalledDomainPack | null {
    const row = this.db.prepare(`SELECT ${columns} FROM domain_packs WHERE id = ?`).get(id) as
      Row | undefined;
    return row ? map(row) : null;
  }
  findByPackId(id: string): InstalledDomainPack | null {
    const row = this.db.prepare(`SELECT ${columns} FROM domain_packs WHERE pack_id = ?`).get(id) as
      Row | undefined;
    return row ? map(row) : null;
  }
  create(input: Parameters<DomainPackRepository['create']>[0]): InstalledDomainPack {
    const id = generateId();
    const installedAt = nowIso();
    const m = input.manifest;
    this.db
      .prepare(
        `INSERT INTO domain_packs (id, pack_id, name, version, author, license, manifest_json, knowledge_base_id, agent_id, installed_at, archive) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        m.id,
        m.name,
        m.version,
        m.author,
        m.license,
        JSON.stringify(m),
        input.knowledgeBaseId,
        input.agentId,
        installedAt,
        Buffer.from(input.archive)
      );
    return {
      id,
      manifest: m,
      knowledgeBaseId: input.knowledgeBaseId,
      agentId: input.agentId,
      installedAt
    };
  }
  readArchive(id: string): Uint8Array | null {
    return (
      (
        this.db.prepare('SELECT archive FROM domain_packs WHERE id = ?').get(id) as
          { archive: Buffer | null } | undefined
      )?.archive ?? null
    );
  }
  delete(id: string): boolean {
    return this.db.prepare('DELETE FROM domain_packs WHERE id = ?').run(id).changes > 0;
  }
}
