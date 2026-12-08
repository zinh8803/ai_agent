import type Database from 'better-sqlite3';
import {
  type IndexingJob,
  type IndexingJobRepository,
  type IndexingJobStatus,
  type IndexingJobType,
  NotFoundError,
  ValidationError,
  generateId,
  nowIso
} from '@zinh8803/shared';

interface IndexingJobRow {
  id: string;
  knowledge_base_id: string;
  document_id: string | null;
  job_type: IndexingJobType;
  status: IndexingJobStatus;
  progress: number;
  attempts: number;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

function mapJobRow(row: IndexingJobRow): IndexingJob {
  return {
    id: row.id,
    knowledgeBaseId: row.knowledge_base_id,
    documentId: row.document_id,
    jobType: row.job_type,
    status: row.status,
    progress: row.progress,
    attempts: row.attempts,
    errorMessage: row.error_message,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class SqliteIndexingJobRepository implements IndexingJobRepository {
  constructor(private readonly db: Database.Database) {}

  public create(params: {
    knowledgeBaseId: string;
    documentId?: string | null;
    jobType: IndexingJobType;
  }): IndexingJob {
    const id = generateId();
    const now = nowIso();
    this.db
      .prepare(
        `INSERT INTO indexing_jobs
         (id, knowledge_base_id, document_id, job_type, status, progress, attempts, error_message, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'Pending', 0, 0, NULL, ?, ?)`
      )
      .run(id, params.knowledgeBaseId, params.documentId ?? null, params.jobType, now, now);

    return this.findById(id)!;
  }

  public findById(id: string): IndexingJob | null {
    const row = this.db.prepare('SELECT * FROM indexing_jobs WHERE id = ?').get(id) as
      | IndexingJobRow
      | undefined;
    return row ? mapJobRow(row) : null;
  }

  public listByKnowledgeBase(knowledgeBaseId: string, limit = 50): IndexingJob[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM indexing_jobs WHERE knowledge_base_id = ? ORDER BY created_at DESC LIMIT ?'
      )
      .all(knowledgeBaseId, limit) as IndexingJobRow[];
    return rows.map(mapJobRow);
  }

  public claimNextPending(): IndexingJob | null {
    const tx = this.db.transaction(() => {
      const nextRow = this.db
        .prepare(
          `SELECT * FROM indexing_jobs
           WHERE status = 'Pending'
           ORDER BY created_at ASC
           LIMIT 1`
        )
        .get() as IndexingJobRow | undefined;

      if (!nextRow) {
        return null;
      }

      const now = nowIso();
      this.db
        .prepare(
          `UPDATE indexing_jobs
           SET status = 'Running', attempts = attempts + 1, updated_at = ?
           WHERE id = ?`
        )
        .run(now, nextRow.id);

      return this.findById(nextRow.id);
    });

    return tx();
  }

  public updateProgress(id: string, progress: number): void {
    const clamped = Math.max(0, Math.min(100, Math.round(progress)));
    this.db
      .prepare('UPDATE indexing_jobs SET progress = ?, updated_at = ? WHERE id = ?')
      .run(clamped, nowIso(), id);
  }

  public markCompleted(id: string): void {
    this.db
      .prepare(
        `UPDATE indexing_jobs
         SET status = 'Completed', progress = 100, error_message = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(nowIso(), id);
  }

  public markFailed(id: string, errorMessage: string): void {
    this.db
      .prepare(
        `UPDATE indexing_jobs
         SET status = 'Failed', error_message = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(errorMessage, nowIso(), id);
  }

  public retryFailed(id: string): IndexingJob {
    const job = this.findById(id);
    if (!job) {
      throw new NotFoundError('IndexingJob', id);
    }
    if (job.status !== 'Failed') {
      throw new ValidationError(`Only Failed indexing jobs can be retried (current: ${job.status}).`);
    }

    this.db
      .prepare(
        `UPDATE indexing_jobs
         SET status = 'Pending', progress = 0, error_message = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(nowIso(), id);

    return this.findById(id)!;
  }
}
