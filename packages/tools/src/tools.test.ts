import { expect, it } from 'vitest';
import { z } from 'zod';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { ToolRegistry, registerReadTools } from './index.js';

it('enforces schemas, permissions, timeout and cancellation', async () => {
  const registry = new ToolRegistry();
  const context = { knowledgeBaseId: 'kb', enabledTools: ['echo', 'stuck', 'invalid'] };
  let calls = 0;
  registry.register({
    name: 'echo',
    description: '',
    permission: 'read',
    timeoutMs: 100,
    inputSchema: z.string(),
    outputSchema: z.string(),
    async execute(input) {
      calls++;
      return input;
    }
  });
  await expect(registry.execute('echo', 3, context)).rejects.toThrow();
  await expect(registry.execute('echo', 'hi', { ...context, enabledTools: [] })).rejects.toThrow();
  expect(calls).toBe(0);
  expect(await registry.execute('echo', 'hi', context)).toBe('hi');
  registry.register({
    name: 'stuck',
    description: '',
    permission: 'read',
    timeoutMs: 10,
    inputSchema: z.string(),
    outputSchema: z.string(),
    execute() {
      return new Promise(() => {});
    }
  });
  await expect(registry.execute('stuck', 'hi', context)).rejects.toMatchObject({
    code: 'EXECUTION_TIMEOUT'
  });
  await expect(
    registry.execute('echo', 'hi', { ...context, signal: AbortSignal.abort() })
  ).rejects.toMatchObject({ code: 'EXECUTION_CANCELLED' });
  registry.register({
    name: 'invalid',
    description: '',
    permission: 'read',
    timeoutMs: 100,
    inputSchema: z.string(),
    outputSchema: z.string().min(5),
    async execute() {
      return 'x';
    }
  });
  await expect(registry.execute('invalid', 'hi', context)).rejects.toThrow();
});

it('scopes all five read tools to the selected KB', async () => {
  const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
  try {
    const repos = db.repositories;
    const kb = repos.knowledgeBases.create({ name: 'A' });
    const other = repos.knowledgeBases.create({ name: 'B' });
    const doc = repos.documents.create({
      knowledgeBaseId: kb.id,
      name: 'guide',
      format: 'txt',
      sha256: '1',
      storagePath: 'guide',
      sizeBytes: 10,
      language: 'en'
    });
    repos.documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: 'API means interface',
      chunks: [
        {
          chunkIndex: 0,
          content: 'API means interface',
          heading: 'Glossary',
          pageNumber: null,
          startOffset: 0,
          endOffset: 19,
          tokenCount: 4,
          embeddingModelVersion: null
        }
      ]
    });
    const registry = new ToolRegistry();
    registerReadTools(registry, repos);
    const enabledTools = [
      'search_knowledge',
      'search_glossary',
      'read_document',
      'get_document_section',
      'get_document_metadata'
    ];
    for (const name of enabledTools) {
      const input = name.startsWith('search')
        ? { query: 'API' }
        : name === 'get_document_section'
          ? { documentId: doc.id, heading: 'Glossary' }
          : { documentId: doc.id };
      expect(
        await registry.execute(name, input, { knowledgeBaseId: kb.id, enabledTools })
      ).toBeTruthy();
      const foreign = registry.execute(name, input, { knowledgeBaseId: other.id, enabledTools });
      if (name.startsWith('search')) expect(await foreign).toEqual([]);
      else await expect(foreign).rejects.toThrow();
    }
  } finally {
    db.close();
  }
});
