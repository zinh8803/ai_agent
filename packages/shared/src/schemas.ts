import { z } from 'zod';

export const LanguageCodeSchema = z.enum(['vi', 'en', 'auto']);
export const OperatingModeSchema = z.enum(['lite', 'standard', 'agent']);
export const SearchModeSchema = z.enum(['keyword', 'semantic', 'hybrid']);
export const DocumentFormatSchema = z.enum([
  'txt',
  'md',
  'pdf',
  'docx',
  'json',
  'csv',
  'html'
]);

export const CreateKnowledgeBaseSchema = z.object({
  name: z.string().trim().min(1, 'Knowledge Base name is required').max(120),
  description: z.string().trim().max(1000).default(''),
  language: LanguageCodeSchema.default('auto'),
  domain: z.string().trim().max(120).default('general'),
  embeddingModel: z.string().trim().min(1).nullable().default(null)
});

export const UpdateKnowledgeBaseSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(1000).optional(),
  language: LanguageCodeSchema.optional(),
  domain: z.string().trim().max(120).optional(),
  embeddingModel: z.string().trim().min(1).nullable().optional()
});

export const ChunkingConfigSchema = z
  .object({
    chunkSizeTokens: z.number().int().min(64).max(4096).default(512),
    chunkOverlapTokens: z.number().int().min(0).max(1024).default(64)
  })
  .refine((cfg) => cfg.chunkOverlapTokens < cfg.chunkSizeTokens, {
    message: 'chunkOverlapTokens must be strictly smaller than chunkSizeTokens'
  });

export const CreateAgentSchema = z.object({
  name: z.string().trim().min(1, 'Agent name is required').max(120),
  description: z.string().trim().max(1000).default(''),
  avatar: z.string().trim().max(500).nullable().default(null),
  systemInstructions: z
    .string()
    .trim()
    .max(16000)
    .default(
      'Bạn là trợ lý tri thức chuyên sâu. Chỉ trả lời dựa trên nguồn tài liệu được cung cấp và trích dẫn nguồn bằng dạng [1], [2].'
    ),
  knowledgeBaseId: z.string().trim().min(1, 'knowledgeBaseId is required'),
  model: z.string().trim().min(1).default('qwen3:4b'),
  responseEffort: z.enum(['low', 'medium', 'high', 'custom']).default('custom'),
  mode: OperatingModeSchema.default('standard'),
  language: LanguageCodeSchema.default('auto'),
  temperature: z.number().min(0).max(2).default(0.2),
  contextLength: z.number().int().min(512).max(131072).default(8192),
  maxOutputTokens: z.number().int().min(64).max(16384).default(1024),
  maxRetrievalAttempts: z.number().int().min(1).max(10).default(3),
  strictDomainMode: z.boolean().default(true),
  requireCitations: z.boolean().default(true),
  allowGeneralKnowledge: z.boolean().default(false),
  enableConversationMemory: z.boolean().default(true),
  enabledTools: z.array(z.string().trim().min(1)).default([])
});

export const UpdateAgentSchema = z.object({
  name: CreateAgentSchema.shape.name.optional(),
  description: CreateAgentSchema.shape.description.removeDefault().optional(),
  avatar: CreateAgentSchema.shape.avatar.removeDefault().optional(),
  systemInstructions: CreateAgentSchema.shape.systemInstructions.removeDefault().optional(),
  knowledgeBaseId: CreateAgentSchema.shape.knowledgeBaseId.optional(),
  model: CreateAgentSchema.shape.model.removeDefault().optional(),
  responseEffort: CreateAgentSchema.shape.responseEffort.removeDefault().optional(),
  mode: CreateAgentSchema.shape.mode.removeDefault().optional(),
  language: CreateAgentSchema.shape.language.removeDefault().optional(),
  temperature: CreateAgentSchema.shape.temperature.removeDefault().optional(),
  contextLength: CreateAgentSchema.shape.contextLength.removeDefault().optional(),
  maxOutputTokens: CreateAgentSchema.shape.maxOutputTokens.removeDefault().optional(),
  maxRetrievalAttempts: CreateAgentSchema.shape.maxRetrievalAttempts.removeDefault().optional(),
  strictDomainMode: CreateAgentSchema.shape.strictDomainMode.removeDefault().optional(),
  requireCitations: CreateAgentSchema.shape.requireCitations.removeDefault().optional(),
  allowGeneralKnowledge: CreateAgentSchema.shape.allowGeneralKnowledge.removeDefault().optional(),
  enableConversationMemory: CreateAgentSchema.shape.enableConversationMemory.removeDefault().optional(),
  enabledTools: CreateAgentSchema.shape.enabledTools.removeDefault().optional()
});

export const AskInputSchema = z.object({
  answerStyle: z.enum(['grounded', 'expanded']).optional(),
  agentId: z.string().trim().min(1),
  question: z.string().trim().min(1, 'Question must not be empty').max(8000),
  conversationId: z.string().trim().min(1).optional(),
  modeOverride: OperatingModeSchema.optional(),
  responseEffort: z.enum(['low', 'medium', 'high', 'custom']).optional(),
  topK: z.number().int().min(1).max(20).optional(),
  maxExecutionTimeMs: z.number().int().min(1000).max(600000).optional()
});
