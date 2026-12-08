import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from '@zinh8803/cli';
import { OllamaChatProvider, OllamaEmbeddingProvider } from '@zinh8803/providers';
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';

function createTwoPagePdf(p1: string, p2: string): Buffer {
  const s1 = `BT /F1 12 Tf 72 720 Td (${p1}) Tj ET`;
  const s2 = `BT /F1 12 Tf 72 720 Td (${p2}) Tj ET`;
  const objs = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 5 0 R >> >> /Contents 7 0 R >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `6 0 obj\n<< /Length ${Buffer.byteLength(s1, 'ascii')} >>\nstream\n${s1}\nendstream\nendobj\n`,
    `7 0 obj\n<< /Length ${Buffer.byteLength(s2, 'ascii')} >>\nstream\n${s2}\nendstream\nendobj\n`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += o;
  }
  const xref = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

describe('Phase 2 E2E — Hybrid Search, Multi-Format Loaders, and Vector Rebuild', () => {
  let dataDir: string;
  let docsDir: string;

  beforeEach(async () => {
    dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-p2-data-'));
    docsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-p2-docs-'));
  });

  afterEach(async () => {
    await fs.rm(dataDir, { recursive: true, force: true });
    await fs.rm(docsDir, { recursive: true, force: true });
  });

  it('ingests PDF + HTML + JSON, retrieves via Hybrid RRF with page citations, runs Lite Mode offline, and rebuilds vectors', async () => {
    const pdfPath = path.join(docsDir, 'handbook.pdf');
    const htmlPath = path.join(docsDir, 'network.html');
    const jsonPath = path.join(docsDir, 'limits.json');

    await fs.writeFile(
      pdfPath,
      createTwoPagePdf(
        'Welcome to Engineering Onboarding Page One',
        'Single Sign-On OAuth2 token lifetime is 8 hours'
      )
    );
    await fs.writeFile(
      htmlPath,
      '<html><body><h1>Network Security</h1><p>Default bind address is 127.0.0.1.</p></body></html>',
      'utf8'
    );
    await fs.writeFile(
      jsonPath,
      JSON.stringify({ runtime: { maxExecutionSeconds: 120, maxRetrievalAttempts: 3 } }),
      'utf8'
    );

    const mockChat = new OllamaChatProvider({
      fetchFn: async () => {
        const encoder = new TextEncoder();
        const stream = new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `${JSON.stringify({ message: { content: 'Thời hạn phiên đăng nhập là 8 giờ [1].' }, done: false })}\n`
              )
            );
            controller.enqueue(
              encoder.encode(
                `${JSON.stringify({ message: { content: '' }, done: true, prompt_eval_count: 70, eval_count: 12 })}\n`
              )
            );
            controller.close();
          }
        });
        return new Response(stream, { status: 200 });
      }
    });

    const mockEmbed = new OllamaEmbeddingProvider({
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string; input: string[] };
        const dims = body.model === 'nomic-embed-text' ? 4 : 3;
        const embeddings = body.input.map((txt) => {
          const lower = txt.toLowerCase();
          if (lower.includes('oauth2') || lower.includes('đăng nhập') || lower.includes('login')) {
            return dims === 4 ? [0.95, 0.05, 0.0, 0.0] : [0.95, 0.05, 0.0];
          }
          return dims === 4 ? [0.05, 0.95, 0.0, 0.0] : [0.05, 0.95, 0.0];
        });
        return new Response(JSON.stringify({ model: body.model, embeddings }), { status: 200 });
      }
    });

    const execCli = async (args: string[], offline = false) => {
      let stdout = '';
      let stderr = '';
      const offlineChat = new OllamaChatProvider({
        fetchFn: async () => {
          throw new TypeError('offline');
        }
      });
      const offlineEmbed = new OllamaEmbeddingProvider({
        fetchFn: async () => {
          throw new TypeError('offline');
        }
      });

      const code = await runCli(['node', 'lka', '--data-dir', dataDir, ...args], {
        io: {
          stdout: (t) => {
            stdout += t;
          },
          stderr: (t) => {
            stderr += t;
          }
        },
        runtimeFactory: (cfg) =>
          createLocalKnowledgeRuntime({
            ...cfg,
            dataDir,
            enableReranking: true,
            chatProvider: offline ? offlineChat : mockChat,
            embeddingProvider: offline ? offlineEmbed : mockEmbed
          })
      });
      return { code, stdout, stderr };
    };

    // 1. Create vector-enabled KB
    const createKb = await execCli([
      'kb',
      'create',
      'CorpKB',
      '--embedding-model',
      'bge-m3',
      '--lang',
      'vi'
    ]);
    expect(createKb.code).toBe(0);
    expect(createKb.stdout).toContain('embedding=bge-m3');

    // 2. Import PDF, HTML, and JSON
    const imp = await execCli(['doc', 'import', 'CorpKB', pdfPath, htmlPath, jsonPath]);
    expect(imp.code).toBe(0);
    expect(imp.stdout).toContain('Imported "handbook.pdf"');
    expect(imp.stdout).toContain('Imported "network.html"');
    expect(imp.stdout).toContain('Imported "limits.json"');

    // 3. Hybrid Search matches Vietnamese query "phiên đăng nhập" -> English PDF Page 2 ("OAuth2 token lifetime")!
    const askHybrid = await execCli([
      'ask',
      'Thời hạn phiên đăng nhập là bao lâu?',
      '--kb',
      'CorpKB',
      '--search-mode',
      'hybrid'
    ]);
    expect(askHybrid.code).toBe(0);
    expect(askHybrid.stdout).toContain('8 giờ [1].');
    expect(askHybrid.stdout).toContain('[1] handbook.pdf (page 2)');

    // 4. Lite Mode works on the exact same KB even when BOTH Ollama Chat & Embedding are completely offline!
    const askLiteOffline = await execCli(
      ['ask', 'What is the default bind address?', '--kb', 'CorpKB', '--lite'],
      true
    );
    expect(askLiteOffline.code).toBe(0);
    expect(askLiteOffline.stdout).toContain('127.0.0.1');

    // 5. Rebuild vector index to a different embedding model (`nomic-embed-text` 4d) and inspect job history
    const rebuild = await execCli([
      'kb',
      'rebuild-vectors',
      'CorpKB',
      '--embedding-model',
      'nomic-embed-text'
    ]);
    expect(rebuild.code).toBe(0);
    expect(rebuild.stdout).toContain('model "nomic-embed-text"');
    expect(rebuild.stdout).toContain('(4d)');

    const jobsList = await execCli(['kb', 'jobs', 'CorpKB']);
    expect(jobsList.code).toBe(0);
    expect(jobsList.stdout).toContain('[Completed] rebuild_vectors');
  });
});
