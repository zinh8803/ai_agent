import type { LocalKnowledgeRuntime } from '@zinh8803/sdk';

interface HttpServer {
  close(callback: (error?: Error) => void): unknown;
}

/** Stop accepting requests, finish indexing, then release the database. */
export async function closeServerRuntime(server: HttpServer, runtime: LocalKnowledgeRuntime): Promise<void> {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  runtime.images.close();
  try {
    await runtime.drainIndexingQueue();
  } finally {
    runtime.close();
  }
}
