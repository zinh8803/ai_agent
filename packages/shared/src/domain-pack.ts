import { z } from 'zod';
import { CreateAgentSchema } from './schemas.js';

export const RUNTIME_VERSION = '0.1.0';
export const DomainPackPoliciesSchema = CreateAgentSchema.pick({
  mode: true,
  responseEffort: true,
  language: true,
  temperature: true,
  contextLength: true,
  maxOutputTokens: true,
  maxRetrievalAttempts: true,
  strictDomainMode: true,
  requireCitations: true,
  allowGeneralKnowledge: true,
  enableConversationMemory: true
})
  .partial()
  .extend({
    enabledTools: z
      .array(
        z.enum([
          'search_knowledge',
          'read_document',
          'get_document_section',
          'search_glossary',
          'get_document_metadata'
        ])
      )
      .max(5)
      .optional()
  })
  .strict();
export const DomainPackManifestSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
    name: z.string().trim().min(1).max(100),
    version: z.string().min(1).max(64),
    description: z.string().max(1000),
    author: z.string().trim().min(1).max(200),
    license: z.string().trim().min(1).max(100),
    supportedLanguages: z
      .array(z.enum(['vi', 'en']))
      .min(1)
      .max(2),
    runtimeCompatibility: z.string().min(1).max(100),
    knowledgeDirectory: z.string().min(1).max(120).default('knowledge'),
    instructionsPath: z.string().min(1).max(120).default('instructions.md'),
    defaultPolicies: DomainPackPoliciesSchema.default({})
  })
  .strict();
export type DomainPackManifest = z.output<typeof DomainPackManifestSchema>;
export interface InstalledDomainPack {
  id: string;
  manifest: DomainPackManifest;
  knowledgeBaseId: string | null;
  agentId: string | null;
  installedAt: string;
}
export interface DomainPackRepository {
  list(): InstalledDomainPack[];
  findById(id: string): InstalledDomainPack | null;
  findByPackId(packId: string): InstalledDomainPack | null;
  create(input: {
    manifest: DomainPackManifest;
    knowledgeBaseId: string;
    agentId: string;
    archive: Uint8Array;
  }): InstalledDomainPack;
  readArchive(id: string): Uint8Array | null;
  delete(id: string): boolean;
}
