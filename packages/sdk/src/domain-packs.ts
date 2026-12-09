import path from 'node:path';
import { validateDomainPack } from '@zinh8803/domain';
import {
  NotFoundError,
  ValidationError,
  type InstalledDomainPack,
  type OperatingMode
} from '@zinh8803/shared';
import type { StorageRepositories, CreateKnowledgeBaseInput, KnowledgeBase, CreateAgentInput, Agent, Document } from '@zinh8803/shared';
import type { IngestBufferInput } from '@zinh8803/knowledge';
interface DomainPackHost {
  repositories: StorageRepositories;
  createKnowledgeBase(input: CreateKnowledgeBaseInput): KnowledgeBase;
  createAgent(input: CreateAgentInput): Agent;
  importDocumentBuffer(input: IngestBufferInput): Promise<unknown>;
  deleteAgent(id: string): boolean;
  deleteKnowledgeBase(id: string): Promise<boolean>;
  listDocuments(id: string): Document[];
  reindexDocument(id: string, signal?: AbortSignal): Promise<unknown>;
}

export interface ImportDomainPackOptions {
  signal?: AbortSignal;
  model?: string;
  mode?: OperatingMode;
  /** Vector indexing is opt-in; no model is downloaded automatically. */
  embeddingModel?: string;
}
/** An installed pack owns the new KB/agent it creates; it never mutates an existing KB. */
export class DomainPackService {
  constructor(private readonly runtime: DomainPackHost) {}
  list(): InstalledDomainPack[] {
    return this.runtime.repositories.domainPacks.list();
  }
  get(id: string): InstalledDomainPack {
    const repo = this.runtime.repositories.domainPacks;
    const pack = repo.findById(id) ?? repo.findByPackId(id);
    if (!pack) throw new NotFoundError('DomainPack', id);
    return pack;
  }
  async import(
    archive: Uint8Array,
    options: ImportDomainPackOptions = {}
  ): Promise<InstalledDomainPack> {
    // Copy before awaiting: caller mutation must not change the bytes persisted after validation.
    const bytes = Uint8Array.from(archive);
    const pack = await validateDomainPack(bytes, options.signal);
    if (this.runtime.repositories.domainPacks.findByPackId(pack.manifest.id)) {
      throw new ValidationError(
        'Domain Pack already installed; export/uninstall before installing another version'
      );
    }
    options.signal?.throwIfAborted();
    if (
      this.runtime.repositories.knowledgeBases.findByName(pack.manifest.name) ||
      this.runtime.repositories.agents.findByName(pack.manifest.name)
    )
      throw new ValidationError('A Knowledge Base or Agent already uses the pack name');
    const kb = this.runtime.createKnowledgeBase({
      name: pack.manifest.name,
      description: pack.manifest.description,
      language:
        pack.manifest.supportedLanguages.length === 1
          ? pack.manifest.supportedLanguages[0]
          : 'auto',
      domain: pack.manifest.name,
      embeddingModel: options.embeddingModel ?? null
    });
    let agentId: string | undefined;
    try {
      for (const [index, document] of pack.documents.entries()) {
        options.signal?.throwIfAborted();
        await this.runtime.importDocumentBuffer({
          knowledgeBaseId: kb.id,
          filename: `${index + 1}-${path.posix.basename(document.filename)}`,
          content: Buffer.from(document.content),
          signal: options.signal
        });
      }
      if (pack.glossary.length)
        await this.runtime.importDocumentBuffer({
          knowledgeBaseId: kb.id,
          filename: 'pack-glossary.md',
          signal: options.signal,
          content: Buffer.from(
            '# Glossary / Thuật ngữ\n\n' +
              pack.glossary.map((entry) => `## ${entry.term}\n\n${entry.definition}`).join('\n\n')
          )
        });
      options.signal?.throwIfAborted();
      const agent = this.runtime.createAgent({
        ...pack.policies,
        name: pack.manifest.name,
        description: pack.manifest.description,
        knowledgeBaseId: kb.id,
        systemInstructions: pack.instructions,
        model: options.model ?? process.env.LKA_DEFAULT_CHAT_MODEL ?? 'qwen3:4b',
        mode: options.mode ?? pack.policies.mode ?? 'lite'
      });
      agentId = agent.id;
      return this.runtime.repositories.domainPacks.create({
        manifest: pack.manifest,
        knowledgeBaseId: kb.id,
        agentId,
        archive: bytes
      });
    } catch (error) {
      if (agentId) this.runtime.deleteAgent(agentId);
      await this.runtime.deleteKnowledgeBase(kb.id);
      throw error;
    }
  }
  export(id: string): Uint8Array {
    const pack = this.get(id);
    const archive = this.runtime.repositories.domainPacks.readArchive(pack.id);
    if (!archive) throw new ValidationError('This installation has no original archive');
    // Original distribution, not a dump of personal conversations or edits to the installed KB.
    return archive;
  }
  async uninstall(id: string): Promise<boolean> {
    const pack = this.get(id);
    if (
      pack.knowledgeBaseId &&
      this.runtime.repositories.knowledgeBases.findById(pack.knowledgeBaseId)
    )
      await this.runtime.deleteKnowledgeBase(pack.knowledgeBaseId);
    if (pack.agentId && this.runtime.repositories.agents.findById(pack.agentId))
      this.runtime.deleteAgent(pack.agentId);
    return this.runtime.repositories.domainPacks.delete(pack.id);
  }
  async rebuild(id: string, signal?: AbortSignal): Promise<void> {
    const pack = this.get(id);
    if (!pack.knowledgeBaseId)
      throw new ValidationError('The installed Knowledge Base was deleted');
    for (const document of this.runtime.listDocuments(pack.knowledgeBaseId)) {
      signal?.throwIfAborted();
      await this.runtime.reindexDocument(document.id, signal);
    }
  }
}
