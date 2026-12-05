import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveSafeChildPath, sanitizeFilename } from '@lka/shared';

export class LocalFileStorage {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  public async saveDocumentFile(params: {
    knowledgeBaseId: string;
    documentId: string;
    originalFilename: string;
    content: Buffer;
  }): Promise<string> {
    const safeKbSegment = sanitizeFilename(params.knowledgeBaseId);
    const safeDocSegment = sanitizeFilename(params.documentId);
    const safeName = sanitizeFilename(params.originalFilename);
    const relativePath = path.join('documents', safeKbSegment, `${safeDocSegment}_${safeName}`);
    const fullPath = resolveSafeChildPath(this.rootDir, relativePath);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, params.content);
    return relativePath;
  }

  public async readDocumentFile(relativeStoragePath: string): Promise<Buffer> {
    const fullPath = resolveSafeChildPath(this.rootDir, relativeStoragePath);
    return fs.readFile(fullPath);
  }

  public async deleteDocumentFile(relativeStoragePath: string): Promise<void> {
    const fullPath = resolveSafeChildPath(this.rootDir, relativeStoragePath);
    try {
      await fs.unlink(fullPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw err;
      }
    }
  }

  public async deleteKnowledgeBaseDirectory(knowledgeBaseId: string): Promise<void> {
    const safeKbSegment = sanitizeFilename(knowledgeBaseId);
    const fullPath = resolveSafeChildPath(this.rootDir, path.join('documents', safeKbSegment));
    await fs.rm(fullPath, { recursive: true, force: true });
  }
}
