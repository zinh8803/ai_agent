import { createServer, type Server } from 'node:http';
import { once } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { normalizeLocalOllamaUrl } from '@zinh8803/shared';
import { OllamaChatProvider, OllamaEmbeddingProvider } from './index.js';

describe('document and question network boundary', () => {
  it('rejects remote and ambiguous endpoints before any request', () => {
    const fetchFn = vi.fn<typeof fetch>();
    for (const baseUrl of ['https://example.com', 'http://192.168.1.2:11434',
      'http://localhost.evil.example', 'http://127.0.0.1@evil.example',
      'http://user:pass@localhost', 'http://localhost/proxy', 'http://localhost?target=secret',
      'http://localhost/#secret', 'file:///tmp/model', 'http://[::ffff:192.168.1.2]']) {
      expect(() => new OllamaChatProvider({ baseUrl, fetchFn })).toThrow();
      expect(() => new OllamaEmbeddingProvider({ baseUrl, fetchFn })).toThrow();
    }
    expect(fetchFn).not.toHaveBeenCalled();
    expect(normalizeLocalOllamaUrl('http://localhost:11434/')).toBe('http://127.0.0.1:11434');
    expect(normalizeLocalOllamaUrl('http://[::1]:11434')).toBe('http://[::1]:11434');
  });

  it('does not forward question or imported text across real HTTP redirects', async () => {
    const servers: Server[] = [];
    const listen = async (server: Server) => {
      servers.push(server);
      server.listen(0, '127.0.0.1');
      await once(server, 'listening');
      const address = server.address();
      if (!address || typeof address === 'string') throw new Error('Missing port');
      return `http://127.0.0.1:${address.port}`;
    };
    let leakedRequests = 0;
    try {
      const destination = await listen(createServer((_req, res) => { leakedRequests++; res.end('{}'); }));
      const source = await listen(createServer((_req, res) => {
        res.writeHead(307, { Location: destination }); res.end();
      }));
      const provider = new OllamaChatProvider({ baseUrl: source });
      const question = { model: 'local-model', messages: [{ role: 'user' as const, content: 'PRIVATE QUESTION' }] };
      await expect(provider.generate(question)).rejects.toThrow();
      await expect((async () => { for await (const _delta of provider.stream(question)) { /* drain */ } })()).rejects.toThrow();
      await expect(new OllamaEmbeddingProvider({ baseUrl: source }).embed({ model: 'local-embed', texts: ['PRIVATE DOCUMENT'] })).rejects.toThrow();
      expect(leakedRequests).toBe(0);
    } finally {
      await Promise.all(servers.map(server => new Promise<void>((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
        server.closeAllConnections();
      })));
    }
  });
});


it('times out after headers for JSON and streaming bodies', async () => {
  const server = createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.flushHeaders();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing port');
  const provider = new OllamaChatProvider({ baseUrl: `http://127.0.0.1:${address.port}` });
  const options = { model: 'test', messages: [], timeoutMs: 100 };
  try {
    await expect(provider.generate(options)).rejects.toThrow();
    await expect((async () => {
      for await (const _delta of provider.stream(options)) { /* drain */ }
    })()).rejects.toThrow();
  } finally {
    await new Promise<void>(resolve => {
      server.close(() => resolve());
      server.closeAllConnections();
    });
  }
});
