import { afterEach, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@lka/storage';
import { CitationEngine } from '@lka/citations';
import type { RetrievedChunk } from '@lka/shared';
import { EvidenceValidator } from './index.js';

const db = new SqliteDatabaseManager({ dbPath: ':memory:' });
afterEach(() => {
  for (const kb of db.repositories.knowledgeBases.list())
    db.repositories.knowledgeBases.delete(kb.id);
});

it('detects numeric conflicts, deleted sources and invalid KBs', () => {
  const repos = db.repositories;
  const kb = repos.knowledgeBases.create({ name: 'Guide' });
  const chunks: RetrievedChunk[] = [];
  const documents: string[] = [];
  for (const port of [4317, 9999]) {
    const content = `The API port is ${port}.`;
    const doc = repos.documents.create({
      knowledgeBaseId: kb.id,
      name: `${port}.txt`,
      format: 'txt',
      sizeBytes: 30,
      sha256: String(port),
      storagePath: `${port}.txt`,
      language: 'en'
    });
    documents.push(doc.id);
    const stored = repos.documents.finalizeIngestion({
      documentId: doc.id,
      extractedText: content,
      chunks: [
        {
          chunkIndex: 0,
          content,
          heading: null,
          pageNumber: null,
          startOffset: 0,
          endOffset: content.length,
          tokenCount: 8,
          embeddingModelVersion: null
        }
      ]
    });
    chunks.push(
      ...stored.map((chunk) => ({
        chunk,
        documentName: doc.name,
        source: 'keyword' as const,
        score: 1
      }))
    );
  }
  const validator = new EvidenceValidator(repos.chunks, new CitationEngine(repos.chunks));
  const input = { knowledgeBaseId: kb.id, question: 'API port', chunks };
  expect(validator.beforeGeneration(input)).toMatchObject({
    sufficient: false,
    issues: ['conflicting_evidence']
  });
  expect(validator.beforeGeneration({ ...input, chunks: [chunks[0]!] }).sufficient).toBe(true);
  expect(
    validator.afterGeneration({
      ...input,
      chunks: [chunks[0]!],
      answer: 'The API port is 4317 [1].'
    }).supported
  ).toBe(true);
  expect(
    validator.afterGeneration({
      ...input,
      chunks: [chunks[0]!],
      answer: 'The API port is 4317 [1]. It supports magic.'
    }).issues
  ).toContain('unverified_claim');
  expect(validator.beforeGeneration({ ...input, knowledgeBaseId: 'other' }).sufficient).toBe(false);
  repos.documents.delete(documents[0]!);
  expect(
    validator.afterGeneration({
      ...input,
      chunks: [chunks[0]!],
      answer: 'The API port is 4317 [1].'
    }).supported
  ).toBe(false);
});
