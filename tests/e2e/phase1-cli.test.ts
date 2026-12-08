import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from '@zinh8803/cli';
import { OllamaChatProvider } from '@zinh8803/providers';
import { createLocalKnowledgeRuntime } from '@zinh8803/sdk';

function createNdjsonStream(lines: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const line of lines) {
        controller.enqueue(encoder.encode(`${line}\n`));
      }
      controller.close();
    }
  });
}

describe('Phase 1 E2E — CLI Knowledge Runtime Flow', () => {
  let tempDir: string;
  let docsDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-e2e-data-'));
    docsDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lka-e2e-docs-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
    await fs.rm(docsDir, { recursive: true, force: true });
  });

  it('completes full lifecycle: kb create -> doc import -> agent create -> ask (Ollama + Lite) -> delete -> verify purged', async () => {
    const mdFile = path.join(docsDir, 'yii2-guide.md');
    const txtFile = path.join(docsDir, 'deployment.txt');

    await fs.writeFile(
      mdFile,
      [
        '# Hướng dẫn Yii2',
        '',
        '## Migration Cơ sở dữ liệu',
        '',
        'Sử dụng lệnh `php yii migrate` để áp dụng các thay đổi cơ sở dữ liệu mới nhất.'
      ].join('\n'),
      'utf8'
    );

    await fs.writeFile(
      txtFile,
      'Mặc định LocalKnowledge Agent chỉ bind vào địa chỉ 127.0.0.1 để đảm bảo an toàn.',
      'utf8'
    );

    const mockOllama = new OllamaChatProvider({
      baseUrl: 'http://127.0.0.1:11434',
      fetchFn: async (url) => {
        const u = String(url);
        if (u.endsWith('/api/version')) {
          return new Response(JSON.stringify({ version: '0.6.2' }), { status: 200 });
        }
        if (u.endsWith('/api/tags')) {
          return new Response(
            JSON.stringify({
              models: [
                {
                  name: 'qwen3:4b',
                  size: 2500000000,
                  digest: 'sha256:111',
                  modified_at: '2026-12-03T00:00:00Z'
                }
              ]
            }),
            { status: 200 }
          );
        }
        if (u.endsWith('/api/chat')) {
          return new Response(
            createNdjsonStream([
              JSON.stringify({
                message: { content: 'Để chạy migration trong Yii2, bạn dùng lệnh ' },
                done: false
              }),
              JSON.stringify({
                message: { content: '`php yii migrate` [1].' },
                done: false
              }),
              JSON.stringify({
                message: { content: '' },
                done: true,
                prompt_eval_count: 85,
                eval_count: 16
              })
            ]),
            { status: 200 }
          );
        }
        return new Response('Not found', { status: 404 });
      }
    });

    const execCli = async (args: string[], useOfflineProvider = false) => {
      let stdout = '';
      let stderr = '';
      const offlineOllama = new OllamaChatProvider({
        baseUrl: 'http://127.0.0.1:59999',
        fetchFn: async () => {
          throw new TypeError('connect ECONNREFUSED');
        }
      });

      const code = await runCli(['node', 'lka', '--data-dir', tempDir, ...args], {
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
            dataDir: tempDir,
            chatProvider: useOfflineProvider ? offlineOllama : mockOllama
          })
      });

      return { code, stdout, stderr };
    };

    // 1. Create KB
    const kbRes = await execCli(['kb', 'create', 'Yii2KB', '--domain', 'PHP Yii2', '--lang', 'vi']);
    expect(kbRes.code).toBe(0);
    expect(kbRes.stdout).toContain('Created Knowledge Base "Yii2KB"');

    // 2. Import Markdown & TXT files
    const importRes = await execCli(['doc', 'import', 'Yii2KB', mdFile, txtFile]);
    expect(importRes.code).toBe(0);
    expect(importRes.stdout).toContain('Imported "yii2-guide.md"');
    expect(importRes.stdout).toContain('Imported "deployment.txt"');

    // 3. Create Agent
    const agentRes = await execCli([
      'agent',
      'create',
      'Yii2Expert',
      '--kb',
      'Yii2KB',
      '--model',
      'qwen3:4b'
    ]);
    expect(agentRes.code).toBe(0);
    expect(agentRes.stdout).toContain('Created Agent "Yii2Expert"');

    // 4. Ask Question in Standard Mode (streaming + verified citation)
    const askRes = await execCli([
      'ask',
      'Lệnh chạy migration cơ sở dữ liệu trong Yii2 là gì?',
      '--agent',
      'Yii2Expert'
    ]);
    expect(askRes.code).toBe(0);
    expect(askRes.stdout).toContain('`php yii migrate` [1].');
    expect(askRes.stdout).toContain('--- Citations ---');
    expect(askRes.stdout).toContain('[1] yii2-guide.md > Hướng dẫn Yii2 > Migration Cơ sở dữ liệu');

    // 5. Friendly error & guidance when Ollama is offline in Standard Mode
    const offlineAsk = await execCli(
      ['ask', 'Lệnh chạy migration trong Yii2?', '--agent', 'Yii2Expert'],
      true
    );
    expect(offlineAsk.code).toBe(1);
    expect(offlineAsk.stderr).toContain('OLLAMA_UNAVAILABLE');
    expect(offlineAsk.stderr).toContain('ollama serve');

    // 6. Lite Mode works even when Ollama is completely offline!
    const liteAsk = await execCli(
      ['ask', 'LocalKnowledge Agent bind vào địa chỉ nào?', '--agent', 'Yii2Expert', '--lite'],
      true
    );
    expect(liteAsk.code).toBe(0);
    expect(liteAsk.stdout).toContain('127.0.0.1');
    expect(liteAsk.stdout).toContain('[1] deployment.txt');

    // 7. Delete yii2-guide.md and verify its knowledge is completely purged from retrieval
    const listDocs = await execCli(['doc', 'list', 'Yii2KB']);
    const idMatch = /yii2-guide\.md \[id=([^\]]+)\]/.exec(listDocs.stdout);
    expect(idMatch?.[1]).toBeTruthy();

    const delRes = await execCli(['doc', 'delete', idMatch![1]!]);
    expect(delRes.code).toBe(0);

    const afterDelAsk = await execCli([
      'ask',
      'Lệnh chạy migration trong Yii2?',
      '--agent',
      'Yii2Expert'
    ]);
    expect(afterDelAsk.code).toBe(0);
    expect(afterDelAsk.stdout).toContain('Không tìm thấy đủ thông tin');
    expect(afterDelAsk.stdout).not.toContain('php yii migrate');
  });
});
