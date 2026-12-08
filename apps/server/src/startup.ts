import { existsSync } from 'node:fs';
import { readFile, copyFile, unlink } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { z } from 'zod';
import { LocalKnowledgeRuntime } from '@zinh8803/sdk';
import { readServerSettings } from './app.js';

const repositoryRoot = fileURLToPath(new URL('../../../', import.meta.url));
export async function openServerRuntime(
  dataDir = path.resolve(repositoryRoot, process.env.LKA_DATA_DIR ?? '.lka-data')
): Promise<LocalKnowledgeRuntime> {
  let initial = new LocalKnowledgeRuntime({ dataDir });
  try {
    const marker = path.join(dataDir, 'restore-pending.json');
    if (existsSync(marker)) {
      const { backupId } = z
        .object({ backupId: z.string().uuid() })
        .parse(JSON.parse(await readFile(marker, 'utf8')));
      const snapshot = path.join(dataDir, 'backups', `${backupId}.sqlite`);
      if (!existsSync(snapshot)) throw new Error('Pending backup snapshot is missing');
      await initial.backupDatabase(path.join(dataDir, 'backups', 'before-restore.sqlite'));
      initial.close();
      await copyFile(snapshot, path.join(dataDir, 'lka.db'));
      initial = new LocalKnowledgeRuntime({ dataDir });
      await unlink(marker);
    }
    const settings = readServerSettings(initial);
    initial.close();
    return new LocalKnowledgeRuntime({
      dataDir,
      ollamaBaseUrl: settings.ollamaBaseUrl,
      defaultEmbeddingModel: settings.embeddingModel,
      maxExecutionTimeMs: settings.maxExecutionTimeMs,
      maxConcurrentRuns: settings.maxConcurrentRuns
    });
  } catch (error) {
    initial.close();
    throw error;
  }
}
