import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { type LocalKnowledgeRuntime } from '@zinh8803/sdk';
import {
  AskInputSchema,
  ImageGenerationSchema,
  CreateAgentSchema,
  UpdateAgentSchema,
  CreateKnowledgeBaseSchema,
  UpdateKnowledgeBaseSchema,
  SearchModeSchema,
  LkaError,
  normalizeLocalOllamaUrl,
  NotFoundError
} from '@zinh8803/shared';

export const SettingsSchema = z
  .object({
    ollamaBaseUrl: z
      .string()
      .url()
      .refine((value) => {
        try { normalizeLocalOllamaUrl(value); return true; } catch { return false; }
      }, 'Ollama URL must be a loopback address without credentials, path, query or fragment')
      .default('http://127.0.0.1:11434'),
    chatModel: z.string().trim().min(1).max(120).default('qwen3:4b'),
    embeddingModel: z.string().trim().min(1).max(120).default('bge-m3'),
    contextLength: z.number().int().min(512).max(131072).default(8192),
    maxExecutionTimeMs: z.number().int().min(1000).max(600000).default(120000),
    maxConcurrentRuns: z.number().int().min(1).max(8).default(1),
    theme: z.enum(['light', 'dark']).default('dark'),
    language: z.enum(['vi', 'en']).default('vi')
  })
  .strict();
export interface ServerOptions {
  origins?: string[];
  hosts?: string[];
  token?: string;
  maxUploadBytes?: number;
}
const SettingsUpdateSchema = z.object({
  ollamaBaseUrl: SettingsSchema.shape.ollamaBaseUrl.removeDefault().optional(),
  chatModel: SettingsSchema.shape.chatModel.removeDefault().optional(),
  embeddingModel: SettingsSchema.shape.embeddingModel.removeDefault().optional(),
  contextLength: SettingsSchema.shape.contextLength.removeDefault().optional(),
  maxExecutionTimeMs: SettingsSchema.shape.maxExecutionTimeMs.removeDefault().optional(),
  maxConcurrentRuns: SettingsSchema.shape.maxConcurrentRuns.removeDefault().optional(),
  theme: SettingsSchema.shape.theme.removeDefault().optional(),
  language: SettingsSchema.shape.language.removeDefault().optional()
}).strict();
const empty = z.object({}).strict();
const idSchema = z.string().min(1).max(200);
export function readServerSettings(runtime: LocalKnowledgeRuntime) {
  return SettingsSchema.parse({
    ollamaBaseUrl: process.env.LKA_OLLAMA_BASE_URL,
    chatModel: process.env.LKA_DEFAULT_CHAT_MODEL,
    embeddingModel: process.env.LKA_DEFAULT_EMBEDDING_MODEL,
    ...((runtime.repositories.settings.get('server') as Record<string, unknown> | null) ?? {})
  });
}
export function createApp(runtime: LocalKnowledgeRuntime, options: ServerOptions = {}) {
  const app = new Hono();
  const repos = runtime.repositories;
  const origins = options.origins ?? [
    'http://127.0.0.1:4317',
    'http://localhost:4317',
    'http://127.0.0.1:5173',
    'http://localhost:5173'
  ];
  const hosts = options.hosts ?? ['127.0.0.1', 'localhost', '[::1]'];
  const paths: Record<string, Record<string, unknown>> = {};
  const fail = (
    c: Context,
    code: string,
    message: string,
    status: 400 | 401 | 403 | 404 | 413 | 500 | 501
  ) => c.json({ error: { code, message } }, status);
  app.use('/api/*', async (c, next) => {
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Cache-Control', 'no-store');
    c.header('Referrer-Policy', 'no-referrer');
    c.header('Cross-Origin-Resource-Policy', 'same-origin');
    if (!hosts.includes(new URL(c.req.url).hostname))
      return fail(c, 'INVALID_HOST', 'Host is not allowed', 403);
    const origin = c.req.header('Origin');
    if (origin && !origins.includes(origin))
      return fail(c, 'INVALID_ORIGIN', 'Origin is not allowed', 403);
    // Cross-site navigations and subresources can omit Origin entirely.
    // Explicit allowed origins retain the separate-port development workflow.
    const site = c.req.header('Sec-Fetch-Site');
    if (!origin && (site === 'cross-site' || site === 'same-site'))
      return fail(c, 'INVALID_ORIGIN', 'Cross-origin browser request is not allowed', 403);
    if (origin) {
      c.header('Access-Control-Allow-Origin', origin);
      c.header('Vary', 'Origin');
    }
    if (c.req.method === 'OPTIONS') {
      c.header('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      c.header('Access-Control-Allow-Headers', 'Content-Type,Authorization');
      return c.body(null, 204);
    }
    if (options.token) {
      const actual = Buffer.from(c.req.header('Authorization') ?? '');
      const expected = Buffer.from(`Bearer ${options.token}`);
      if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
        return fail(c, 'UNAUTHORIZED', 'Bearer token required', 401);
    }
    await next();
  });
  app.use(
    '/api/*',
    bodyLimit({
      maxSize: options.maxUploadBytes ?? 50 * 1024 * 1024,
      onError: (c) => fail(c, 'UPLOAD_LIMIT', 'Request exceeds upload limit', 413)
    })
  );
  app.onError((error, c) => {
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return c.json(
        {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid request',
            details: error instanceof z.ZodError ? error.issues : undefined
          }
        },
        400
      );
    if (error instanceof LkaError)
      return c.json(
        { error: { code: error.code, message: error.message, guidance: error.userGuidance } },
        error.statusCode as 400
      );
    return fail(c, 'INTERNAL_ERROR', 'The operation failed. Check local server logs.', 500);
  });
  app.notFound((c) => fail(c, 'NOT_FOUND', 'Route not found', 404));
  function route<S extends z.ZodType>(
    method: string,
    url: string,
    schema: S,
    handler: (c: Context, body: z.output<S>) => Response | Promise<Response>,
    multipart = false
  ) {
    const openPath = url.replace(/:([^/]+)/g, '{$1}');
    const params = [...url.matchAll(/:([^/]+)/g)].map((match) => ({
      name: match[1],
      in: 'path',
      required: true,
      schema: { type: 'string' }
    }));
    const operation: Record<string, unknown> = {
      tags: [url.split('/')[2]],
      parameters: params,
      responses: {
        '200': { description: 'Success' },
        '201': { description: 'Resource created (create/upload routes)' },
        '202': { description: 'Indexing job queued (reindex/rebuild routes)' },
        '400': { description: 'Validation error' },
        '401': { description: 'Bearer token required or invalid' },
        '403': { description: 'Host or Origin not allowed' },
        '404': { description: 'Not found' },
        '413': { description: 'Request exceeds size limit' },
        '500': { description: 'Operation failed' },
        '501': { description: 'Domain Pack operation reserved for Phase 5' }
      }
    };
    if (method === 'POST' || method === 'PATCH')
      operation.requestBody = {
        required: true,
        content: {
          [multipart ? 'multipart/form-data' : 'application/json']: {
            schema: multipart
              ? {
                  type: 'object',
                  required: ['file'],
                  properties: { file: { type: 'string', format: 'binary' } }
                }
              : z.toJSONSchema(schema, { target: 'openapi-3.0', io: 'input' })
          }
        }
      };
    paths[openPath] = { ...paths[openPath], [method.toLowerCase()]: operation };
    app.on(method, url, async (c) =>
      handler(
        c,
        schema.parse(multipart || !['POST', 'PATCH'].includes(method) ? {} : await c.req.json())
      )
    );
  }
  const id = (c: Context) => idSchema.parse(c.req.param('id'));
  const kb = (c: Context) => runtime.resolveKnowledgeBase(id(c));
  const document = (c: Context) => {
    const kbId = idSchema.parse(c.req.query('knowledgeBaseId'));
    const doc = repos.documents.findById(id(c));
    if (!doc || doc.knowledgeBaseId !== kbId) throw new NotFoundError('Document', id(c));
    return doc;
  };
  const conversation = (c: Context) => {
    const value = repos.conversations.findById(id(c));
    if (!value) throw new NotFoundError('Conversation', id(c));
    return value;
  };
  const run = (c: Context) => {
    const value = repos.runs.findById(id(c));
    if (!value) throw new NotFoundError('Run', id(c));
    return value;
  };
  const settings = () => readServerSettings(runtime);
  route('GET', '/api/health', empty, (c) => c.json({ status: 'ok' }));
  route('GET', '/api/images/status', empty, async (c) => c.json(await runtime.images.checkStatus(c.req.raw.signal)));
  route('GET', '/api/images', empty, async (c) => c.json(await runtime.images.list()));
  route('POST', '/api/images/jobs', ImageGenerationSchema, (c, body) => c.json(runtime.images.start(body), 202));
  route('GET', '/api/images/jobs/:id', empty, (c) => c.json(runtime.images.getJob(id(c))));
  route('POST', '/api/images/jobs/:id/cancel', empty, (c) => c.json(runtime.images.cancel(id(c))));
  route('GET', '/api/images/:id/file', empty, async (c) => {
    const imageId = z.string().uuid().parse(id(c));
    c.header('Content-Disposition', `inline; filename="image-${imageId}.png"`);
    return c.body(new Uint8Array(await runtime.images.read(imageId)), 200, { 'Content-Type': 'image/png' });
  });
  route('DELETE', '/api/images/:id', empty, async (c) => {
    await runtime.images.delete(z.string().uuid().parse(id(c))); return c.json({ deleted: true });
  });
  route('GET', '/api/system/info', empty, (c) =>
    c.json({
      version: '0.1.0',
      knowledgeBases: runtime.listKnowledgeBases().length,
      agents: runtime.listAgents().length,
      documents: repos.documents.countAll(),
      memory: process.memoryUsage(),
      dataDir: runtime.dataDir,
      activeRuns: repos.runs
        .listRecent(1000)
        .filter((item) => !['Completed', 'Failed', 'Cancelled'].includes(item.status)).length
    })
  );
  route('GET', '/api/system/settings', empty, (c) => c.json(settings()));
  route('PATCH', '/api/system/settings', SettingsUpdateSchema, (c, body) => {
    const next = SettingsSchema.parse({ ...settings(), ...body });
    repos.settings.set('server', next);
    return c.json({ settings: next, restartRequired: true });
  });
  route('POST', '/api/system/backup', empty, async (c) => {
    const backupId = randomUUID();
    const file = path.join(runtime.dataDir, 'backups', `${backupId}.sqlite`);
    await mkdir(path.dirname(file), { recursive: true });
    await runtime.backupDatabase(file);
    const data = await readFile(file);
    c.header('Content-Disposition', 'attachment; filename="knowledge.sqlite"');
    c.header('X-Backup-Id', backupId);
    return c.body(new Uint8Array(data), 200, { 'Content-Type': 'application/vnd.sqlite3' });
  });
  route('GET', '/api/system/backups', empty, async (c) => {
    const directory = path.join(runtime.dataDir, 'backups');
    await mkdir(directory, { recursive: true });
    const files = (await readdir(directory)).filter((name) =>
      /^[a-f0-9-]{36}\.sqlite$/u.test(name)
    );
    return c.json(
      await Promise.all(
        files.map(async (name) => {
          const info = await stat(path.join(directory, name));
          return {
            id: name.slice(0, -7),
            createdAt: info.mtime.toISOString(),
            sizeBytes: info.size
          };
        })
      )
    );
  });
  route(
    'POST',
    '/api/system/restore',
    z.object({ backupId: z.string().uuid(), confirmed: z.literal(true) }).strict(),
    async (c, b) => {
      const file = path.join(runtime.dataDir, 'backups', `${b.backupId}.sqlite`);
      await stat(file).catch(() => {
        throw new NotFoundError('Backup', b.backupId);
      });
      await writeFile(
        path.join(runtime.dataDir, 'restore-pending.json'),
        JSON.stringify({ backupId: b.backupId })
      );
      return c.json({ staged: true, restartRequired: true });
    }
  );
  route('GET', '/api/models', empty, async (c) =>
    c.json(await runtime.chatProvider.listModels(c.req.raw.signal))
  );
  route('GET', '/api/models/status', empty, async (c) =>
    c.json(await runtime.checkModelStatus(c.req.raw.signal))
  );
  route('POST', '/api/models/test', z.object({ model: idSchema }).strict(), async (c, b) =>
    c.json({ available: await runtime.chatProvider.hasModel(b.model, c.req.raw.signal) })
  );
  route(
    'POST',
    '/api/models/pull',
    z.object({ model: idSchema, confirmed: z.literal(true) }).strict(),
    (c, b) =>
      streamSSE(c, async (stream) => {
        const controller = new AbortController();
        stream.onAbort(() => controller.abort());
        const signal = AbortSignal.any([controller.signal, c.req.raw.signal]);
        let writes = Promise.resolve();
        try {
          await runtime.pullModel({
            model: b.model,
            confirmedByUser: true,
            signal,
            onProgress: (status, completed, total) => {
              writes = writes
                .then(() =>
                  stream.writeSSE({
                    event: 'progress',
                    data: JSON.stringify({ status, completed, total })
                  })
                )
                .catch(() => controller.abort());
            }
          });
          await writes;
          if (!signal.aborted) await stream.writeSSE({ event: 'done', data: '{}' });
        } catch (error) {
          if (!signal.aborted)
            await stream.writeSSE({
              event: 'error',
              data: JSON.stringify({
                message: error instanceof Error ? error.message : 'Pull failed'
              })
            });
        }
      })
  );
  route('GET', '/api/knowledge-bases', empty, (c) => c.json(runtime.listKnowledgeBases()));
  route('POST', '/api/knowledge-bases', CreateKnowledgeBaseSchema.strict(), (c, b) =>
    c.json(runtime.createKnowledgeBase(b), 201)
  );
  route('GET', '/api/knowledge-bases/:id', empty, (c) => c.json(kb(c)));
  route('PATCH', '/api/knowledge-bases/:id', UpdateKnowledgeBaseSchema.strict(), (c, b) =>
    c.json(repos.knowledgeBases.update(kb(c).id, b))
  );
  route('DELETE', '/api/knowledge-bases/:id', empty, async (c) =>
    c.json({ deleted: await runtime.deleteKnowledgeBase(kb(c).id) })
  );
  route(
    'POST',
    '/api/knowledge-bases/:id/search',
    z
      .object({
        query: z.string().trim().min(1).max(8000),
        mode: SearchModeSchema.default('keyword'),
        topK: z.number().int().min(1).max(20).default(5)
      })
      .strict(),
    async (c, b) =>
      c.json(
        await runtime.searchKnowledge({ ...b, knowledgeBaseId: kb(c).id, signal: c.req.raw.signal })
      )
  );
  route(
    'POST',
    '/api/knowledge-bases/:id/rebuild-vectors',
    z.object({ embeddingModel: idSchema.optional() }).strict(),
    (c, b) => {
      const job = runtime.enqueueRebuildVectors(kb(c).id, b.embeddingModel);
      void runtime.drainIndexingQueue().catch(() => {});
      return c.json(job, 202);
    }
  );
  route('GET', '/api/knowledge-bases/:id/jobs', empty, (c) =>
    c.json(runtime.listIndexingJobs(kb(c).id))
  );
  route('POST', '/api/knowledge-bases/:id/documents/import-stream', empty, async (c) => {
    const knowledgeBaseId = kb(c).id;
    const form = await c.req.formData();
    const file = form.get('file');
    if (!(file instanceof File) || !file.size || /[\\/]|\.\./u.test(file.name))
      return fail(c, 'INVALID_FILE', 'Select a supported file with a safe filename', 400);
    const content = Buffer.from(await file.arrayBuffer());
    return streamSSE(c, async stream => {
      const controller = new AbortController();
      stream.onAbort(() => controller.abort());
      try {
        const result = await runtime.importDocumentBuffer({ knowledgeBaseId, filename: file.name, content,
          signal: controller.signal,
          onProgress: async progress => { await stream.writeSSE({ event: 'progress', data: JSON.stringify(progress) }); }
        });
        await stream.writeSSE({ event: 'result', data: JSON.stringify({ documentId: result.document.id }) });
      } catch (error) {
        if (!controller.signal.aborted) await stream.writeSSE({ event: 'error', data: JSON.stringify({ message: error instanceof LkaError ? error.message : 'Import failed. Check the file format and local server.' }) });
      }
    });
  }, true);
  route('GET', '/api/knowledge-bases/:id/documents', empty, (c) =>
    c.json(runtime.listDocuments(kb(c).id).map(({ storagePath: _path, ...doc }) => doc))
  );
  route(
    'POST',
    '/api/knowledge-bases/:id/documents',
    empty,
    async (c) => {
      const knowledgeBaseId = kb(c).id;
      const form = await c.req.formData();
      const file = form.get('file');
      if (!(file instanceof File) || !file.size || /[\\/]|\.\./u.test(file.name))
        return fail(c, 'INVALID_FILE', 'Select a supported file with a safe filename', 400);
      const result = await runtime.importDocumentBuffer({
        knowledgeBaseId,
        filename: file.name,
        content: Buffer.from(await file.arrayBuffer()),
        signal: c.req.raw.signal
      });
      const { storagePath: _path, ...publicDocument } = result.document;
      return c.json({ ...result, document: publicDocument }, 201);
    },
    true
  );
  route('GET', '/api/documents/:id', empty, (c) => {
    const { storagePath: _path, ...doc } = document(c);
    return c.json(doc);
  });
  route('GET', '/api/documents/:id/chunks', empty, (c) => {
    const doc = document(c);
    return c.json(repos.chunks.listByDocument(doc.knowledgeBaseId, doc.id));
  });
  route('GET', '/api/documents/:id/source', empty, (c) => {
    const doc = document(c);
    return c.json(runtime.getDocumentSource(doc.knowledgeBaseId, doc.id, idSchema.parse(c.req.query('chunkId'))));
  });
  route('GET', '/api/documents/:id/quality', empty, (c) => {
    const doc = document(c);
    return c.json(runtime.inspectDocument(doc.knowledgeBaseId, doc.id));
  });
  route('DELETE', '/api/documents/:id', empty, async (c) =>
    c.json({ deleted: await runtime.deleteDocument(document(c).id) })
  );
  route('POST', '/api/documents/:id/reindex', empty, (c) => {
    const job = runtime.enqueueReindexDocument(document(c).id);
    void runtime.drainIndexingQueue().catch(() => {});
    return c.json(job, 202);
  });
  route('GET', '/api/agents', empty, (c) => c.json(runtime.listAgents()));
  route(
    'POST',
    '/api/agents',
    UpdateAgentSchema.required({ name: true, knowledgeBaseId: true }).strict(),
    (c, b) =>
      c.json(
        runtime.createAgent(
          CreateAgentSchema.parse({
            model: settings().chatModel,
            contextLength: settings().contextLength,
            ...b
          })
        ),
        201
      )
  );
  route('GET', '/api/agents/:id', empty, (c) => c.json(runtime.resolveAgent(id(c))));
  route('PATCH', '/api/agents/:id', UpdateAgentSchema.strict(), (c, b) => {
    runtime.resolveAgent(id(c));
    if (b.knowledgeBaseId) runtime.resolveKnowledgeBase(b.knowledgeBaseId);
    return c.json(repos.agents.update(id(c), b));
  });
  route('DELETE', '/api/agents/:id', empty, (c) => c.json({ deleted: runtime.deleteAgent(id(c)) }));
  const ask = AskInputSchema.omit({ agentId: true })
    .extend({ searchMode: SearchModeSchema.optional() })
    .strict();
  route('POST', '/api/agents/:id/ask', ask, async (c, b) =>
    c.json(await runtime.ask({ ...b, agentId: id(c), signal: c.req.raw.signal }))
  );
  route('POST', '/api/agents/:id/stream', ask, (c, b) => {
    const agentId = runtime.resolveAgent(id(c)).id;
    return streamSSE(c, async (stream) => {
      const controller = new AbortController();
      stream.onAbort(() => controller.abort());
      const signal = AbortSignal.any([controller.signal, c.req.raw.signal]);
      let writes = Promise.resolve();
      try {
        const result = await runtime.ask({
          ...b,
          agentId,
          signal,
          onToken: (token) => {
            writes = writes
              .then(() => stream.writeSSE({ event: 'token', data: JSON.stringify({ token }) }))
              .catch(() => controller.abort());
          }
        });
        await writes;
        if (!signal.aborted)
          await stream.writeSSE({ event: 'result', data: JSON.stringify(result) });
      } catch (error) {
        if (!signal.aborted)
          await stream.writeSSE({
            event: 'error',
            data: JSON.stringify({
              code: error instanceof LkaError ? error.code : 'EXECUTION_FAILED',
              message: error instanceof Error ? error.message : 'Execution failed'
            })
          });
      }
    });
  });
  route('GET', '/api/conversations', empty, (c) =>
    c.json(runtime.listConversations(idSchema.optional().parse(c.req.query('agentId'))))
  );
  route(
    'POST',
    '/api/conversations',
    z.object({ agentId: idSchema, title: z.string().max(200).optional() }).strict(),
    (c, b) => c.json(repos.conversations.create(runtime.resolveAgent(b.agentId).id, b.title), 201)
  );
  route('GET', '/api/conversations/:id', empty, (c) => c.json(conversation(c)));
  route(
    'PATCH',
    '/api/conversations/:id',
    z.object({ title: z.string().trim().min(1).max(200) }).strict(),
    (c, b) => {
      const value = conversation(c);
      runtime.memory.rename(value.id, value.agentId, b.title);
      return c.json(repos.conversations.findById(value.id));
    }
  );
  route('DELETE', '/api/conversations/:id', empty, (c) =>
    c.json({ deleted: repos.conversations.delete(conversation(c).id) })
  );
  route('GET', '/api/conversations/:id/messages', empty, (c) =>
    c.json(
      runtime.getConversationMessages(conversation(c).id, 1000).map((message) => ({
        ...message,
        citations: repos.conversations.listCitationsByMessage(message.id)
      }))
    )
  );
  route('GET', '/api/conversations/:id/export', empty, (c) => {
    const value = conversation(c);
    const format = z.enum(['json', 'markdown']).parse(c.req.query('format') ?? 'json');
    c.header(
      'Content-Disposition',
      `attachment; filename="conversation.${format === 'json' ? 'json' : 'md'}"`
    );
    return c.text(runtime.memory.export(value.id, value.agentId, format));
  });
  route('POST', '/api/conversations/:id/regenerate', AskInputSchema.pick({ responseEffort: true, answerStyle: true }), async (c, body) => {
    const value = conversation(c);
    return c.json(await runtime.regenerate(value.id, value.agentId, c.req.raw.signal, body.responseEffort, body.answerStyle));
  });
  route('GET', '/api/runs', empty, (c) => c.json(repos.runs.listRecent(100)));
  route('GET', '/api/runs/page', empty, (c) => {
    const query = z.object({
      page: z.coerce.number().int().min(1).max(100000000).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(10)
    }).parse(c.req.query());
    return c.json(repos.runs.listPage(query.page, query.pageSize));
  });
  route('GET', '/api/runs/:id', empty, (c) => c.json(run(c)));
  route('GET', '/api/runs/:id/steps', empty, (c) => c.json(repos.runs.listSteps(run(c).id)));
  route('POST', '/api/runs/:id/cancel', empty, (c) =>
    c.json({ cancelled: runtime.cancelRun(run(c).id) })
  );
  route('GET', '/api/domain-packs', empty, (c) =>
    c.json({ supported: true, items: runtime.domainPacks.list() })
  );
  route(
    'POST',
    '/api/domain-packs/import',
    empty,
    async (c) => {
      const form = await c.req.formData();
      const file = form.get('file');
      if (!(file instanceof File) || !file.size || !file.name.toLowerCase().endsWith('.zip'))
        return fail(c, 'INVALID_FILE', 'Select a Domain Pack ZIP archive', 400);
      const pack = await runtime.domainPacks.import(new Uint8Array(await file.arrayBuffer()), {
        signal: c.req.raw.signal,
        model: settings().chatModel
      });
      return c.json(pack, 201);
    },
    true
  );
  route('GET', '/api/domain-packs/:id', empty, (c) => c.json(runtime.domainPacks.get(id(c))));
  route('GET', '/api/domain-packs/:id/export', empty, (c) => {
    const pack = runtime.domainPacks.get(id(c));
    c.header('Content-Disposition', `attachment; filename="${pack.manifest.id}.zip"`);
    return c.body(new Uint8Array(runtime.domainPacks.export(pack.id)), 200, {
      'Content-Type': 'application/zip'
    });
  });
  route('POST', '/api/domain-packs/:id/rebuild', empty, async (c) => {
    await runtime.domainPacks.rebuild(id(c), c.req.raw.signal);
    return c.json({ rebuilt: true });
  });
  route('DELETE', '/api/domain-packs/:id', empty, async (c) =>
    c.json({ deleted: await runtime.domainPacks.uninstall(id(c)) })
  );
  for (const [url, operations] of Object.entries(paths))
    if (url.startsWith('/api/documents/'))
      for (const operation of Object.values(operations)) {
        const value = operation as { parameters: unknown[] };
        value.parameters.push({
          name: 'knowledgeBaseId',
          in: 'query',
          required: true,
          schema: { type: 'string' }
        });
      }
  for (const [url, name, schema] of [
    ['/api/conversations', 'agentId', { type: 'string' }],
    [
      '/api/conversations/{id}/export',
      'format',
      { type: 'string', enum: ['json', 'markdown'], default: 'json' }
    ]
  ] as const) {
    const operation = paths[url]?.get as { parameters: unknown[] };
    operation.parameters.push({ name, in: 'query', required: false, schema });
  }
  for (const url of ['/api/agents/{id}/stream', '/api/models/pull']) {
    const operation = paths[url]?.post as { responses: Record<string, unknown> };
    operation.responses['200'] = {
      description: url.endsWith('/pull')
        ? 'SSE: progress, done, error'
        : 'SSE: token, result (AskResult), error',
      content: { 'text/event-stream': { schema: { type: 'string' } } }
    };
  }
  app.get('/api/openapi.json', (c) =>
    c.json({
      openapi: '3.0.3',
      info: { title: 'LocalKnowledge API', version: '0.1.0' },
      paths,
      components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } },
      security: options.token ? [{ bearerAuth: [] }] : []
    })
  );
  return app;
}
