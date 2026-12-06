import type { Message } from './types.js';
export interface ToolContext {
  knowledgeBaseId: string;
  enabledTools: readonly string[];
  signal?: AbortSignal;
}
export interface ToolDefinition<I = unknown, O = unknown> {
  name: string;
  description: string;
  permission: 'read';
  timeoutMs: number;
  inputSchema: { parse(value: unknown): I };
  outputSchema: { parse(value: unknown): O };
  execute(input: I, context: ToolContext): Promise<O>;
}
export interface ToolRegistryPort {
  execute(name: string, input: unknown, context: ToolContext): Promise<unknown>;
}
export interface ConversationMemoryPort {
  window(conversationId: string, agentId: string, tokenBudget: number): Message[];
}

export interface QuestionInterpreterPort {
  interpret(input: {
    question: string;
    model: string;
    useModel: boolean;
    knowledgeBase: { name: string; domain: string };
    signal?: AbortSignal;
  }): Promise<{ question: string; needsClarification: boolean }>;
}
