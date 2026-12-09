import { describe, expect, it } from 'vitest';
import {
  ConsentRequiredError,
  ExecutionCancelledError,
  ModelNotFoundError
} from '@zinh8803/shared';
import {
  OllamaChatProvider,
  OllamaEmbeddingProvider,
  StreamingThinkingFilter
} from './index.js';

function createNdjsonStream(lines: string[], delayMs = 0): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      for (const line of lines) {
        if (delayMs > 0) {
          await new Promise((r) => setTimeout(r, delayMs));
        }
        controller.enqueue(encoder.encode(`${line}\n`));
      }
      controller.close();
    }
  });
}

describe('@zinh8803/providers', () => {
  it('filters split <think>...</think> blocks cleanly in StreamingThinkingFilter', () => {
    const filter = new StreamingThinkingFilter();
    const parts = [
      '<thi',
      'nk>Suy nghĩ nội bộ không hiển thị',
      '</th',
      'ink>\n\nCâu trả lời ',
      'chính xác [1].'
    ];

    let visible = '';
    for (const p of parts) {
      visible += filter.push(p);
    }
    visible += filter.flush();

    expect(visible).toBe('Câu trả lời chính xác [1].');
  });

  it('reports friendly unavailable guidance when Ollama connection fails', async () => {
    const provider = new OllamaChatProvider({
      baseUrl: 'http://127.0.0.1:59999',
      fetchFn: async () => {
        throw new TypeError('fetch failed');
      }
    });

    const status = await provider.checkStatus();
    expect(status.available).toBe(false);
    expect(status.guidance).toContain('ollama serve');
  });

  it('lists models, checks availability, and enforces explicit user consent on pullModel', async () => {
    const provider = new OllamaChatProvider({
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
                  size: 2_500_000_000,
                  digest: 'sha256:abc',
                  modified_at: '2026-12-03T00:00:00Z',
                  details: { family: 'qwen3', parameter_size: '4B', quantization_level: 'Q4_K_M' }
                }
              ]
            }),
            { status: 200 }
          );
        }
        return new Response('Not found', { status: 404 });
      }
    });

    const status = await provider.checkStatus();
    expect(status.available).toBe(true);
    expect(status.version).toBe('0.6.2');
    expect(await provider.hasModel('qwen3:4b')).toBe(true);
    expect(await provider.hasModel('bge-m3')).toBe(false);

    await expect(
      provider.pullModel({ model: 'qwen3:4b', confirmedByUser: false })
    ).rejects.toThrow(ConsentRequiredError);
  });

  it('streams NDJSON tokens, strips private thinking, and throws ModelNotFoundError on 404', async () => {
    const provider = new OllamaChatProvider({
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string };
        if (body.model === 'missing:model') {
          return new Response(JSON.stringify({ error: 'model "missing:model" not found' }), {
            status: 404
          });
        }

        const stream = createNdjsonStream([
          JSON.stringify({ message: { content: '<think>internal reasoning</think>' }, done: false }),
          JSON.stringify({ message: { content: 'Xin chào ' }, done: false }),
          JSON.stringify({ message: { content: 'từ tài liệu [1].' }, done: false }),
          JSON.stringify({
            message: { content: '' },
            done: true,
            prompt_eval_count: 42,
            eval_count: 10
          })
        ]);
        return new Response(stream, { status: 200 });
      }
    });

    await expect(
      provider.generate({
        model: 'missing:model',
        messages: [{ role: 'user', content: 'Hi' }]
      })
    ).rejects.toThrow(ModelNotFoundError);

    let fullText = '';
    let promptTokens: number | null = null;
    for await (const delta of provider.stream({
      model: 'qwen3:4b',
      messages: [{ role: 'user', content: 'Xin chào' }]
    })) {
      fullText += delta.token;
      if (delta.done) {
        promptTokens = delta.promptTokens ?? null;
      }
    }

    expect(fullText).toBe('Xin chào từ tài liệu [1].');
    expect(promptTokens).toBe(42);
  });

  it('cancels streaming cleanly via AbortSignal', async () => {
    const controller = new AbortController();
    const provider = new OllamaChatProvider({
      fetchFn: async () => {
        const stream = createNdjsonStream(
          [
            JSON.stringify({ message: { content: 'Token 1 ' }, done: false }),
            JSON.stringify({ message: { content: 'Token 2 ' }, done: false }),
            JSON.stringify({ message: { content: 'Token 3 ' }, done: true })
          ],
          30
        );
        return new Response(stream, { status: 200 });
      }
    });

    const received: string[] = [];
    await expect(async () => {
      for await (const delta of provider.stream({
        model: 'qwen3:4b',
        messages: [{ role: 'user', content: 'Test cancel' }],
        signal: controller.signal
      })) {
        received.push(delta.token);
        controller.abort();
      }
    }).rejects.toThrow(ExecutionCancelledError);

    expect(received.length).toBe(1);
  });

  it('batches embedding requests and reuses LRU cache for duplicate texts', async () => {
    const requestedBatches: string[][] = [];
    const embedProvider = new OllamaEmbeddingProvider({
      batchSize: 2,
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string; input: string[] };
        if (body.model === 'missing-embed') {
          return new Response(JSON.stringify({ error: 'model not found' }), { status: 404 });
        }
        requestedBatches.push(body.input);
        const embeddings = body.input.map((text) => [text.length, 0.5, 0.25]);
        return new Response(JSON.stringify({ model: body.model, embeddings }), { status: 200 });
      }
    });

    const first = await embedProvider.embed({
      model: 'bge-m3',
      texts: ['alpha', 'beta', 'gamma']
    });
    expect(first.dimensions).toBe(3);
    expect(first.embeddings).toHaveLength(3);
    expect(requestedBatches).toEqual([['alpha', 'beta'], ['gamma']]);

    // Second call with 2 cached ('alpha', 'gamma') and 1 new ('delta') should only fetch ['delta']
    const second = await embedProvider.embed({
      model: 'bge-m3',
      texts: ['alpha', 'delta', 'gamma']
    });
    expect(second.embeddings[0]).toEqual([5, 0.5, 0.25]);
    expect(second.embeddings[1]).toEqual([5, 0.5, 0.25]);
    expect(requestedBatches).toHaveLength(3);
    expect(requestedBatches[2]).toEqual(['delta']);

    await expect(
      embedProvider.embed({ model: 'missing-embed', texts: ['test'] })
    ).rejects.toThrow(ModelNotFoundError);
  });
});


it('separates Qwen3 thinking from visible generated and streamed answers', async () => {
  const provider = new OllamaChatProvider({ fetchFn: async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { think: boolean; stream: boolean };
    expect(body.think).toBe(true);
    const message = { thinking: 'PRIVATE TEST MARKER', content: 'Bản tóm tắt tiếng Việt.' };
    return body.stream
      ? new Response(createNdjsonStream([
          JSON.stringify({ message: { thinking: 'PRIVATE TEST MARKER', content: '' }, done: false }),
          JSON.stringify({ message, done: true })
        ]))
      : new Response(JSON.stringify({ message, done: true }));
  }});
  const options = { model: 'qwen3:4b', messages: [{ role: 'user' as const, content: 'Tóm tắt' }] };
  expect((await provider.generate(options)).content).toBe('Bản tóm tắt tiếng Việt.');
  let output = '';
  for await (const delta of provider.stream(options)) output += delta.token;
  expect(output).toBe('Bản tóm tắt tiếng Việt.');
});
it('reports thinking-only token exhaustion instead of an empty successful answer', async () => {
  const provider = new OllamaChatProvider({ fetchFn: async (_url, init) => {
    const body = JSON.parse(String(init?.body)) as { stream: boolean };
    const chunk = { message: { thinking: 'PRIVATE TEST MARKER', content: '' }, done: true };
    return body.stream ? new Response(createNdjsonStream([JSON.stringify(chunk)])) : new Response(JSON.stringify(chunk));
  }});
  const options = { model: 'qwen3:4b', messages: [{ role: 'user' as const, content: 'Tóm tắt' }] };
  await expect(provider.generate(options)).rejects.toThrow('no final answer');
  await expect((async () => { for await (const delta of provider.stream(options)) void delta; })()).rejects.toThrow('no final answer');
});

it.each([
  { message: { content: 'Partial answer' }, done: false },
  { message: { content: 'Partial answer' }, done: true, done_reason: 'length' }
])('does not mark a truncated model stream complete: %j', async (chunk) => {
  const provider = new OllamaChatProvider({ fetchFn: async () => new Response(createNdjsonStream([JSON.stringify(chunk)])) });
  const done: boolean[] = [];
  await expect((async () => {
    for await (const delta of provider.stream({ model: 'local', messages: [] })) done.push(delta.done);
  })()).rejects.toThrow(/completion|token limit/);
  expect(done).not.toContain(true);
});
it('filters mixed-case thinking tags split across chunks', () => {
  const filter = new StreamingThinkingFilter();
  const output = ['<TH', 'INK>private', '</Thi', 'nk>Visible'].map((part) => filter.push(part)).join('') + filter.flush();
  expect(output).toBe('Visible');
});
it('never returns an unterminated thinking block from generate', async () => {
  const provider = new OllamaChatProvider({ fetchFn: async () => new Response(JSON.stringify({ message: { content: '<THINK>private' } })) });
  await expect(provider.generate({ model: 'local', messages: [] })).rejects.toThrow('no final answer');
});


it('rejects a truncated model download instead of reporting success', async () => {
  const provider = new OllamaChatProvider({
    fetchFn: async () => new Response(createNdjsonStream([JSON.stringify({ status: 'pulling manifest' })]))
  });
  await expect(provider.pullModel({ model: 'test', confirmedByUser: true })).rejects.toThrow('before completion');
});
