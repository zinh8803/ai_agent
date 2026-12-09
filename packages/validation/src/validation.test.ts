import { afterEach, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '@zinh8803/storage';
import { CitationEngine } from '@zinh8803/citations';
import type { RetrievedChunk } from '@zinh8803/shared';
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

it('does not mistake IP addresses, decimals or standalone numbers for contradictory assertions', () => {
  const repos = db.repositories;
  const kb = repos.knowledgeBases.create({ name: 'Network' });
  const content = 'Bind address is 127.0.0.1. Version is 2.5. Price is 1.25.\n120\n3\nChương 4.\nChương 5.\nHình 3‑1: Sơ đồ ý niệm 18\nHình 3‑2: Sơ đồ ý niệm 24\nQuay lại bước 1\nQuay lại bước 2\n4.1: Kiểm tra thông tin không hợp lệ\n3.1: Kiểm tra thông tin không hợp lệ';
  const doc = repos.documents.create({ knowledgeBaseId: kb.id, name: 'network.txt', format: 'txt',
    sizeBytes: 100, sha256: 'ip', storagePath: 'ip', language: 'en' });
  const chunks = repos.documents.finalizeIngestion({ documentId: doc.id, extractedText: content, chunks: [
    { chunkIndex: 0, content, heading: null, pageNumber: null, startOffset: 0, endOffset: content.length,
      tokenCount: 25, embeddingModelVersion: null }
  ] });
  const result = new EvidenceValidator(repos.chunks, new CitationEngine(repos.chunks)).beforeGeneration({
    knowledgeBaseId: kb.id, question: 'Bind address', chunks: chunks.map((chunk) => ({ chunk, documentName: doc.name, source: 'keyword', score: 1 }))
  });
  expect(result.sufficient).toBe(true);
  expect(result.issues).toEqual([]);
});
