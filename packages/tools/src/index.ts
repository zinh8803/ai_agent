import { z } from 'zod';
import {
  ExecutionCancelledError,
  ExecutionTimeoutError,
  NotFoundError,
  ValidationError,
  type StorageRepositories,
  type ToolContext,
  type ToolDefinition,
  type ToolRegistryPort
} from '@zinh8803/shared';

export class ToolRegistry implements ToolRegistryPort {
  private readonly handlers = new Map<
    string,
    (input: unknown, context: ToolContext) => Promise<unknown>
  >();
  public register<I, O>(tool: ToolDefinition<I, O>): void {
    if (
      this.handlers.has(tool.name) ||
      tool.permission !== 'read' ||
      !Number.isFinite(tool.timeoutMs) ||
      tool.timeoutMs <= 0
    )
      throw new ValidationError('Invalid or duplicate tool');
    this.handlers.set(tool.name, async (input, context) => {
      const parsed = tool.inputSchema.parse(input);
      const controller = new AbortController();
      const signal = context.signal
        ? AbortSignal.any([controller.signal, context.signal])
        : controller.signal;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let abort: (() => void) | undefined;
      try {
        return await Promise.race([
          new Promise<never>((_, reject) => {
            abort = () => reject(new ExecutionCancelledError());
            if (signal.aborted) abort();
            else signal.addEventListener('abort', abort, { once: true });
            timer = setTimeout(() => {
              reject(new ExecutionTimeoutError(tool.timeoutMs));
              controller.abort();
            }, tool.timeoutMs);
          }),
          Promise.resolve().then(async () => {
            if (signal.aborted) throw new ExecutionCancelledError();
            return tool.outputSchema.parse(await tool.execute(parsed, { ...context, signal }));
          })
        ]);
      } finally {
        clearTimeout(timer);
        if (abort) signal.removeEventListener('abort', abort);
      }
    });
  }
  public async execute(name: string, input: unknown, context: ToolContext): Promise<unknown> {
    if (!context.enabledTools.includes(name)) throw new ValidationError('Tool permission denied');
    const handler = this.handlers.get(name);
    if (!handler) throw new NotFoundError('Tool', name);
    if (context.signal?.aborted) throw new ExecutionCancelledError();
    return handler(input, context);
  }
}

export function registerReadTools(registry: ToolRegistry, repos: StorageRepositories): void {
  const text = z.string().trim().min(1).max(2000);
  const searchInput = z.object({ query: text }).strict();
  const source = z.object({
    id: z.string(),
    documentId: z.string(),
    content: z.string(),
    heading: z.string().nullable()
  });
  const scopedDocument = (id: string, context: ToolContext) => {
    const doc = repos.documents
      .listByKnowledgeBase(context.knowledgeBaseId)
      .find((item) => item.id === id);
    if (!doc) throw new NotFoundError('Document', id);
    return doc;
  };
  for (const name of ['search_knowledge', 'search_glossary'])
    registry.register({
      name,
      description:
        name === 'search_glossary'
          ? 'Search glossary headings in this knowledge base'
          : 'Search this knowledge base',
      permission: 'read',
      timeoutMs: 5000,
      inputSchema: searchInput,
      outputSchema: z.array(source),
      async execute({ query }, context) {
        const tokens = query.match(/[\p{L}\p{N}_]+/gu) ?? [];
        if (!tokens.length) return [];
        return repos.chunks
          .searchKeyword({
            knowledgeBaseId: context.knowledgeBaseId,
            ftsQuery: tokens.map((token) => `"${token}"`).join(' OR '),
            limit: 20
          })
          .filter(
            ({ chunk }) =>
              name !== 'search_glossary' || /glossary|thuật ngữ/iu.test(chunk.heading ?? '')
          )
          .map(({ chunk }) => ({
            id: chunk.id,
            documentId: chunk.documentId,
            content: chunk.content,
            heading: chunk.heading
          }));
      }
    });
  registry.register({
    name: 'read_document',
    description: 'Read document text',
    permission: 'read',
    timeoutMs: 5000,
    inputSchema: z.object({ documentId: text }).strict(),
    outputSchema: z.object({ id: z.string(), content: z.string() }),
    async execute({ documentId }, context) {
      const doc = scopedDocument(documentId, context);
      return { id: doc.id, content: doc.extractedText };
    }
  });
  registry.register({
    name: 'get_document_metadata',
    description: 'Read document metadata',
    permission: 'read',
    timeoutMs: 5000,
    inputSchema: z.object({ documentId: text }).strict(),
    outputSchema: z.object({
      id: z.string(),
      name: z.string(),
      format: z.string(),
      chunkCount: z.number()
    }),
    async execute({ documentId }, context) {
      const doc = scopedDocument(documentId, context);
      return { id: doc.id, name: doc.name, format: doc.format, chunkCount: doc.chunkCount };
    }
  });
  registry.register({
    name: 'get_document_section',
    description: 'Read chunks by exact heading',
    permission: 'read',
    timeoutMs: 5000,
    inputSchema: z.object({ documentId: text, heading: text }).strict(),
    outputSchema: z.array(source),
    async execute({ documentId, heading }, context) {
      scopedDocument(documentId, context);
      return repos.chunks
        .listByDocument(context.knowledgeBaseId, documentId)
        .filter((chunk) => chunk.heading === heading)
        .map((chunk) => ({
          id: chunk.id,
          documentId,
          content: chunk.content,
          heading: chunk.heading
        }));
    }
  });
}
