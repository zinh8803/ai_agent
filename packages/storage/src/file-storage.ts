import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveSafeChildPath, sanitizeFilename, SecurityError } from '@zinh8803/shared';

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

    await this.assertNoSymlinks(fullPath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await this.assertNoSymlinks(fullPath);
    await fs.writeFile(fullPath, params.content);
    return relativePath;
  }

  public async readDocumentFile(relativeStoragePath: string): Promise<Buffer> {
    const fullPath = resolveSafeChildPath(this.rootDir, relativeStoragePath);
    await this.assertNoSymlinks(fullPath);
    return fs.readFile(fullPath);
  }

  public async deleteDocumentFile(relativeStoragePath: string): Promise<void> {
    const fullPath = resolveSafeChildPath(this.rootDir, relativeStoragePath);
    await this.assertNoSymlinks(fullPath);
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
    await this.assertNoSymlinks(fullPath);
    await fs.rm(fullPath, { recursive: true, force: true });
  }

  // The storage directory must remain writable only by the trusted local owner.
  // These checks reject existing symlinks; Node does not offer portable openat traversal.
  private async assertNoSymlinks(fullPath: string): Promise<void> {
    const relative = path.relative(this.rootDir, fullPath);
    let current = this.rootDir;
    for (const segment of ['', ...relative.split(path.sep)]) {
      current = path.join(current, segment);
      try {
        if ((await fs.lstat(current)).isSymbolicLink()) {
          throw new SecurityError('Symlinks are forbidden inside document storage.');
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
      }
    }
  }

}
