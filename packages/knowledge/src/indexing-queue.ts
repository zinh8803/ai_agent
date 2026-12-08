import {
  type IndexingJob,
  type Logger,
  NoopLogger,
  NotFoundError,
  type StorageRepositories
} from '@zinh8803/shared';
import type { DocumentIngestionService } from './ingestion-service.js';

export interface BackgroundIndexingQueueOptions {
  repositories: StorageRepositories;
  ingestionService: DocumentIngestionService;
  logger?: Logger;
}

/**
 * Lightweight, SQLite-backed background indexing queue (`indexing_jobs` table).
 * Processes pending jobs sequentially without requiring Redis or external brokers.
 */
export class BackgroundIndexingQueue {
  private readonly repos: StorageRepositories;
  private readonly ingestion: DocumentIngestionService;
  private readonly logger: Logger;
  private processingPromise: Promise<void> | null = null;

  constructor(options: BackgroundIndexingQueueOptions) {
    this.repos = options.repositories;
    this.ingestion = options.ingestionService;
    this.logger = options.logger ?? new NoopLogger();
  }

  public enqueueReindexDocument(documentId: string): IndexingJob {
    const doc = this.repos.documents.findById(documentId);
    if (!doc) {
      throw new NotFoundError('Document', documentId);
    }

    const job = this.repos.indexingJobs.create({
      knowledgeBaseId: doc.knowledgeBaseId,
      documentId: doc.id,
      jobType: 'reindex'
    });

    this.kickWorker();
    return job;
  }

  public enqueueRebuildVectors(knowledgeBaseId: string, embeddingModel?: string): IndexingJob {
    const kb = this.repos.knowledgeBases.findById(knowledgeBaseId);
    if (!kb) {
      throw new NotFoundError('KnowledgeBase', knowledgeBaseId);
    }

    if (embeddingModel && embeddingModel !== kb.embeddingModel) {
      this.repos.knowledgeBases.update(kb.id, { embeddingModel });
    }

    const job = this.repos.indexingJobs.create({
      knowledgeBaseId: kb.id,
      documentId: null,
      jobType: 'rebuild_vectors'
    });

    this.kickWorker();
    return job;
  }

  public retryFailedJob(jobId: string): IndexingJob {
    const job = this.repos.indexingJobs.retryFailed(jobId);
    this.kickWorker();
    return job;
  }

  /** Whether a worker still owns database work, including its final cleanup. */
  public get isProcessing(): boolean {
    return this.processingPromise !== null;
  }

  /** Waits until all currently queued jobs have finished processing */
  public async drain(): Promise<void> {
    this.kickWorker();
    while (this.processingPromise) {
      await this.processingPromise;
    }
  }

  private kickWorker(): void {
    if (this.processingPromise) {
      return;
    }

    this.processingPromise = this.processLoop().finally(() => {
      this.processingPromise = null;
    });
    // Enqueue is synchronous: observe worker failures even when no caller drains.
    // Keep the original rejected promise so drain() can still report the failure.
    void this.processingPromise.catch((error: unknown) => {
      try {
        this.logger.error('Background indexing worker stopped', {
          error: error instanceof Error ? error.message : String(error)
        });
      } catch { /* A logger must not create another detached rejection. */ }
    });
  }

  private async processLoop(): Promise<void> {
    while (true) {
      const job = this.repos.indexingJobs.claimNextPending();
      if (!job) {
        break;
      }

      try {
        this.repos.indexingJobs.updateProgress(job.id, 10);

        if (job.jobType === 'rebuild_vectors') {
          await this.ingestion.rebuildKnowledgeBaseVectors({
            knowledgeBaseId: job.knowledgeBaseId,
            onProgress: (pct) => {
              this.repos.indexingJobs.updateProgress(job.id, Math.max(10, pct));
            }
          });
        } else if (job.documentId) {
          this.repos.indexingJobs.updateProgress(job.id, 30);
          await this.ingestion.reindexDocument(job.documentId);
        }

        this.repos.indexingJobs.markCompleted(job.id);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.logger.error('Background indexing job failed', { jobId: job.id, error: message });
        this.repos.indexingJobs.markFailed(job.id, message);
      }
    }
  }
}
