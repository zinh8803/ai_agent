import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { openServerRuntime } from './startup.js';
import { closeServerRuntime } from './shutdown.js';

const host = process.env.LKA_SERVER_HOST ?? process.env.LKA_HOST ?? '127.0.0.1';
const port = Number(process.env.LKA_SERVER_PORT ?? process.env.LKA_PORT ?? 4317);
const token = process.env.LKA_AUTH_TOKEN;
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && (!token || token.length < 24))
  throw new Error('LAN binding requires LKA_AUTH_TOKEN (at least 24 characters)');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
const runtime = await openServerRuntime();
const origins = (
  process.env.LKA_ALLOWED_ORIGINS ??
  `http://127.0.0.1:${port},http://localhost:${port},http://127.0.0.1:5173,http://localhost:5173`
).split(',');
const hosts = [...new Set(origins.map((origin) => new URL(origin).hostname))];
const app = createApp(runtime, { token, origins, hosts });
app.use('/*', async (c, next) => {
  c.header('Referrer-Policy', 'no-referrer');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  await next();
});
const webRoot = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const docsRoot = fileURLToPath(new URL('../../docs/.vitepress/dist/', import.meta.url));
app.get('/docs', (c) => c.redirect('/docs/'));
app.use(
  '/docs/*',
  serveStatic({ root: docsRoot, rewriteRequestPath: (url) => url.replace(/^\/docs/u, '') })
);
// VitePress emits .html files, while links can omit the extension.
app.use('/docs/*', async (c, next) => {
  if (!/\/[^/.]+$/u.test(c.req.path)) return next();
  return serveStatic({
    root: docsRoot,
    rewriteRequestPath: (url) => `${url.replace(/^\/docs/u, '')}.html`
  })(c, next);
});
app.get('/docs/*', (c) =>
  c.text('Documentation page not found. Run pnpm build to build local docs.', 404)
);
app.use('/*', async (c, next) => {
  if (c.req.path.startsWith('/api/'))
    return c.json({ error: { code: 'NOT_FOUND', message: 'Route not found' } }, 404);
  c.header(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'"
  );
  await next();
});
app.use('/*', serveStatic({ root: webRoot }));
app.get('*', serveStatic({ path: `${webRoot}/index.html` }));
const server = serve({ fetch: app.fetch, hostname: host, port }, () =>
  console.log(`LocalKnowledge: http://${host}:${port}`)
);
let shuttingDown = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.on(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    void closeServerRuntime(server, runtime).then(
      () => process.exit(0),
      (error: unknown) => { console.error('Shutdown failed:', error); process.exit(1); }
    );
  });
