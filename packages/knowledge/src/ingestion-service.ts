import fs from 'node:fs/promises';
import path from 'node:path';
import {
  type ChunkingConfig,
  type ImportProgress,
  type Document,
  type DocumentChunk,
  DuplicateDocumentError,
  type EmbeddingProvider,
  ExecutionCancelledError,
  type LanguageCode,
  type Logger,
  NoopLogger,
  NotFoundError,
  type StorageRepositories,
  type TokenCounter,
  ValidationError,
  generateId,
  sanitizeFilename,
  sha256Hex
} from '@zinh8803/shared';
import type { LocalFileStorage } from '@zinh8803/storage';
import { ChunkingEngine } from './chunker.js';
import {
  type DocumentLoader,
  createDefaultDocumentLoaders,
  detectDocumentFormat
} from './loaders.js';
import { detectTextLanguage } from './normalizer.js';

export interface DocumentIngestionServiceOptions {
  repositories: StorageRepositories;
  fileStorage: LocalFileStorage;
  embeddingProvider?: EmbeddingProvider;
  defaultEmbeddingModel?: string;
  enableVectorIndexing?: boolean;
  chunkingConfig?: Partial<ChunkingConfig>;
  tokenCounter?: TokenCounter;
  loaders?: DocumentLoader[];
  maxUploadBytes?: number;
  logger?: Logger;
}

export interface IngestBufferInput {
  onProgress?: (progress: ImportProgress) => void | Promise<void>;
  knowledgeBaseId: string;
  filename: string;
  content: Buffer;
  language?: LanguageCode;
  /** When true, updates an existing document with the same name incrementally if content changed, or no-ops if sha256 matches */
  incremental?: boolean;
  signal?: AbortSignal;
}

export interface IngestResult {
  document: Document;
  chunks: DocumentChunk[];
  skippedUnchanged?: boolean;
  embeddedChunksCount: number;
}

export interface RebuildVectorsResult {
  knowledgeBaseId: string;
  embeddingModel: string;
  dimensions: number;
  documentsProcessed: number;
  chunksEmbedded: number;
}

export class DocumentIngestionService {
  private readonly repos: StorageRepositories;
  private readonly fileStorage: LocalFileStorage;
  private readonly embeddingProvider?: EmbeddingProvider;
  private readonly defaultEmbeddingModel: string;
  private readonly enableVectorIndexing: boolean;
  private readonly chunker: ChunkingEngine;
  private readonly loaders: DocumentLoader[];
  private readonly maxUploadBytes: number;
  private readonly logger: Logger;

  constructor(options: DocumentIngestionServiceOptions) {
    this.repos = options.repositories;
    this.fileStorage = options.fileStorage;
    this.embeddingProvider = options.embeddingProvider;
    this.defaultEmbeddingModel =
      options.defaultEmbeddingModel ?? process.env.LKA_DEFAULT_EMBEDDING_MODEL ?? 'bge-m3';
    this.enableVectorIndexing = options.enableVectorIndexing ?? Boolean(options.embeddingProvider);
    this.chunker = new ChunkingEngine(options.chunkingConfig, options.tokenCounter);
    this.loaders = options.loaders ?? createDefaultDocumentLoaders();
    this.maxUploadBytes = options.maxUploadBytes ?? 50 * 1024 * 1024;
    this.logger = options.logger ?? new NoopLogger();
  }

  public async ingestFromFile(params: {
    knowledgeBaseId: string;
    filePath: string;
    language?: LanguageCode;
    incremental?: boolean;
    signal?: AbortSignal;
  }): Promise<IngestResult> {
    const resolved = path.resolve(params.filePath);
    let stat;
    try {
      stat = await fs.stat(resolved);
    } catch {
      throw new NotFoundError('File', resolved);
    }

    if (!stat.isFile()) {
      throw new ValidationError(`Path is not a regular file: ${resolved}`);
    }
    if (stat.size > this.maxUploadBytes) {
      throw new ValidationError(
        `File exceeds maximum allowed size (${this.maxUploadBytes} bytes).`,
        { sizeBytes: stat.size, maxUploadBytes: this.maxUploadBytes }
      );
    }

    const content = await fs.readFile(resolved);
    return this.ingestBuffer({
      knowledgeBaseId: params.knowledgeBaseId,
      filename: path.basename(resolved),
      content,
      language: params.language,
      incremental: params.incremental,
      signal: params.signal
    });
  }

  public async ingestBuffer(input: IngestBufferInput): Promise<IngestResult> {
    if (input.signal?.aborted) {
      throw new ExecutionCancelledError();
    }

    const kb = this.repos.knowledgeBases.findById(input.knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', input.knowledgeBaseId);
    }

    const safeName = sanitizeFilename(input.filename);
    const format = detectDocumentFormat(safeName);

    if (input.content.byteLength === 0) {
      throw new ValidationError(`Document "${safeName}" is empty.`);
    }
    if (input.content.byteLength > this.maxUploadBytes) {
      throw new ValidationError(
        `Document "${safeName}" exceeds maximum upload size (${this.maxUploadBytes} bytes).`
      );
    }

    const sha256 = sha256Hex(input.content);
    const duplicateChecksumDoc = this.repos.documents.findByChecksum(kb.id, sha256);

    if (duplicateChecksumDoc) {
      if (input.incremental && duplicateChecksumDoc.status === 'Ready') {
        return {
          document: duplicateChecksumDoc,
          chunks: this.repos.chunks.listByDocument(kb.id, duplicateChecksumDoc.id),
          skippedUnchanged: true,
          embeddedChunksCount: 0
        };
      }
      throw new DuplicateDocumentError(kb.id, duplicateChecksumDoc.id, sha256);
    }

    // Preserve the working document until its replacement finishes indexing.
    const existingSameName = input.incremental
      ? this.repos.documents.listByKnowledgeBase(kb.id).find((d) => d.name === safeName && d.status === 'Ready')
      : undefined;

    const tempStorageKey = generateId();
    const storagePath = await this.fileStorage.saveDocumentFile({
      knowledgeBaseId: kb.id,
      documentId: tempStorageKey,
      originalFilename: safeName,
      content: input.content
    });

    const docRecord = this.repos.documents.create({
      knowledgeBaseId: kb.id,
      name: safeName,
      format,
      sizeBytes: input.content.byteLength,
      sha256,
      storagePath,
      language: input.language ?? kb.language
    });

    const result = await this.processStoredDocument(docRecord.id, input.content, input.signal, input.onProgress);
    if (existingSameName) await this.deleteDocument(existingSameName.id);
    return result;
  }

  public async reindexDocument(documentId: string, signal?: AbortSignal): Promise<IngestResult> {
    const doc = this.repos.documents.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document', documentId);
    }

    const content = await this.fileStorage.readDocumentFile(doc.storagePath);
    return this.processStoredDocument(doc.id, content, signal);
  }

  public async rebuildKnowledgeBaseVectors(params: {
    knowledgeBaseId: string;
    embeddingModel?: string;
    signal?: AbortSignal;
    onProgress?: (progressPercent: number) => void;
  }): Promise<RebuildVectorsResult> {
    if (!this.embeddingProvider) {
      throw new ValidationError(
        'Cannot rebuild vector index because no EmbeddingProvider is configured.'
      );
    }

    const kb = this.repos.knowledgeBases.findById(params.knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', params.knowledgeBaseId);
    }

    const targetModel = params.embeddingModel ?? kb.embeddingModel ?? this.defaultEmbeddingModel;
    if (!targetModel) {
      throw new ValidationError('Embedding model must be specified for vector rebuild.');
    }

    // Purge all existing incompatible/old vectors first so models never mix
    this.repos.vectors.deleteByKnowledgeBase(kb.id);
    this.repos.knowledgeBases.update(kb.id, { embeddingModel: targetModel });

    const readyDocs = this.repos.documents
      .listByKnowledgeBase(kb.id)
      .filter((d) => d.status === 'Ready');

    if (readyDocs.length === 0) {
      params.onProgress?.(100);
      return {
        knowledgeBaseId: kb.id,
        embeddingModel: targetModel,
        dimensions: 0,
        documentsProcessed: 0,
        chunksEmbedded: 0
      };
    }

    let dimensions = 0;
    let chunksEmbedded = 0;

    for (let i = 0; i < readyDocs.length; i++) {
      if (params.signal?.aborted) {
        throw new ExecutionCancelledError();
      }

      const doc = readyDocs[i]!;
      const docChunks = this.repos.chunks.listByDocument(kb.id, doc.id);
      if (docChunks.length > 0) {
        const embedRes = await this.embeddingProvider.embed({
          model: targetModel,
          texts: docChunks.map((c) => c.content),
          signal: params.signal
        });
        dimensions = embedRes.dimensions;
        this.repos.vectors.upsertEmbeddings({
          knowledgeBaseId: kb.id,
          modelName: targetModel,
          dimensions: embedRes.dimensions,
          items: docChunks.map((c, idx) => ({
            chunkId: c.id,
            embedding: embedRes.embeddings[idx]!
          }))
        });
        chunksEmbedded += docChunks.length;
      }

      const pct = Math.round(((i + 1) / readyDocs.length) * 100);
      params.onProgress?.(pct);
    }

    return {
      knowledgeBaseId: kb.id,
      embeddingModel: targetModel,
      dimensions,
      documentsProcessed: readyDocs.length,
      chunksEmbedded
    };
  }

  public async deleteDocument(documentId: string): Promise<boolean> {
    const doc = this.repos.documents.findById(documentId);
    if (!doc) {
      return false;
    }

    this.repos.vectors.deleteByDocument(documentId);
    const deleted = this.repos.documents.delete(documentId);
    await this.fileStorage.deleteDocumentFile(doc.storagePath);
    return deleted;
  }

  private async processStoredDocument(
    documentId: string,
    rawContent: Buffer,
    signal?: AbortSignal,
    onProgress?: IngestBufferInput['onProgress']
  ): Promise<IngestResult> {
    const doc = this.repos.documents.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document', documentId);
    }

    const kb = this.repos.knowledgeBases.findById(doc.knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', doc.knowledgeBaseId);
    }

    try {
      await onProgress?.({ stage: 'parsing', percent: 5 });
      this.repos.documents.updateStatus(doc.id, 'Parsing');
      const loader = this.loaders.find((l) => l.supports(doc.format));
      if (!loader) {
        throw new ValidationError(`No loader registered for format "${doc.format}".`);
      }

      const parsed = await loader.parse(rawContent, doc.name);
      if (!parsed.normalizedText) {
        throw new ValidationError(`Document "${doc.name}" contains no extractable text.`);
      }

      const detectedLang =
        doc.language === 'auto' ? detectTextLanguage(parsed.normalizedText) : doc.language;

      if (signal?.aborted) throw new ExecutionCancelledError();
      await onProgress?.({ stage: 'chunking', percent: 20 });
      this.repos.documents.updateStatus(doc.id, 'Chunking');
      const generatedChunks = this.chunker.chunkDocument(parsed);
      if (generatedChunks.length === 0) {
        throw new ValidationError(`Document "${doc.name}" produced zero chunks.`);
      }

      // Optional Embedding step when vector mode is active for this KB / service
      const shouldEmbed =
        this.enableVectorIndexing &&
        Boolean(this.embeddingProvider) &&
        Boolean(kb.embeddingModel);
      const targetModel = kb.embeddingModel ?? this.defaultEmbeddingModel;
      let computedEmbeddings: { dimensions: number; vectors: number[][] } | null = null;

      if (shouldEmbed && this.embeddingProvider && targetModel) {
        this.repos.documents.updateStatus(doc.id, 'Embedding');
        computedEmbeddings = { dimensions: 0, vectors: [] };
        await onProgress?.({ stage: 'embedding', percent: 25, completedChunks: 0, totalChunks: generatedChunks.length });
        for (let offset = 0; offset < generatedChunks.length; offset += 16) {
          if (signal?.aborted) throw new ExecutionCancelledError();
          const batch = generatedChunks.slice(offset, offset + 16);
          const embedRes = await this.embeddingProvider.embed({ model: targetModel, texts: batch.map(chunk => chunk.content), signal });
          if (embedRes.embeddings.length !== batch.length || (computedEmbeddings.dimensions && computedEmbeddings.dimensions !== embedRes.dimensions)) throw new ValidationError('Invalid embedding batch');
          computedEmbeddings.dimensions = embedRes.dimensions;
          computedEmbeddings.vectors.push(...embedRes.embeddings);
          await onProgress?.({ stage: 'embedding', percent: 25 + Math.floor(65 * computedEmbeddings.vectors.length / generatedChunks.length), completedChunks: computedEmbeddings.vectors.length, totalChunks: generatedChunks.length });
        }
      }

      if (signal?.aborted) throw new ExecutionCancelledError();
      await onProgress?.({ stage: 'indexing', percent: 95 });
      this.repos.documents.updateStatus(doc.id, 'Indexing');
      const savedChunks = this.repos.documents.finalizeIngestion({
        documentId: doc.id,
        extractedText: parsed.normalizedText,
        chunks: generatedChunks.map((c) => ({
          chunkIndex: c.chunkIndex,
          content: c.content,
          heading: c.heading,
          pageNumber: c.pageNumber,
          startOffset: c.startOffset,
          endOffset: c.endOffset,
          tokenCount: c.tokenCount,
          embeddingModelVersion: computedEmbeddings ? targetModel : null
        }))
      });

      if (computedEmbeddings && targetModel) {
        this.repos.vectors.upsertEmbeddings({
          knowledgeBaseId: kb.id,
          modelName: targetModel,
          dimensions: computedEmbeddings.dimensions,
          items: savedChunks.map((sc, idx) => ({
            chunkId: sc.id,
            embedding: computedEmbeddings.vectors[idx]!
          }))
        });
      }

      // Indexes are durable now; a disconnected progress listener cannot undo success.
      try { await onProgress?.({ stage: 'complete', percent: 100 }); } catch { /* notification only */ }
      this.logger.info('Document ingested successfully', {
        documentId: doc.id,
        knowledgeBaseId: doc.knowledgeBaseId,
        chunkCount: savedChunks.length,
        embedded: Boolean(computedEmbeddings),
        detectedLang
      });

      return {
        document: this.repos.documents.findById(doc.id)!,
        chunks: savedChunks,
        embeddedChunksCount: computedEmbeddings ? savedChunks.length : 0
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.repos.documents.updateStatus(doc.id, 'Failed', message);
      throw err;
    }
  }
}
