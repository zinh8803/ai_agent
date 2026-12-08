import {
  type ChatCompletionOptions,
  type ChatCompletionResult,
  type ChatProvider,
  type ChatStreamDelta,
  ConsentRequiredError,
  normalizeLocalOllamaUrl,
  ExecutionCancelledError,
  ExecutionTimeoutError,
  ModelNotFoundError,
  type ModelInfo,
  type OllamaStatus,
  OllamaUnavailableError,
  type PullModelOptions
} from '@zinh8803/shared';
import { StreamingThinkingFilter, stripThinkingTags } from './thinking-filter.js';

export interface OllamaProviderConfig {
  baseUrl?: string;
  defaultTimeoutMs?: number;
  fetchFn?: typeof fetch;
}

interface OllamaTagsResponse {
  models?: Array<{
    name: string;
    size: number;
    digest: string;
    modified_at: string;
    details?: {
      family?: string;
      parameter_size?: string;
      quantization_level?: string;
    };
  }>;
}

interface OllamaChatChunk {
  model?: string;
  message?: {
    role?: string;
    content?: string;
  };
  done?: boolean;
  done_reason?: string;
  prompt_eval_count?: number;
  eval_count?: number;
  error?: string;
}

function normalizeModelTag(name: string): string {
  const trimmed = name.trim();
  return trimmed.includes(':') ? trimmed : `${trimmed}:latest`;
}

export class OllamaChatProvider implements ChatProvider {
  public readonly name = 'ollama';
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(config: OllamaProviderConfig = {}) {
    const rawUrl = config.baseUrl ?? process.env.LKA_OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
    this.baseUrl = normalizeLocalOllamaUrl(rawUrl);
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 120_000;
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
  }

  public getBaseUrl(): string {
    return this.baseUrl;
  }

  public async checkStatus(signal?: AbortSignal): Promise<OllamaStatus> {
    try {
      const versionRes = await this.request('/api/version', {
        method: 'GET',
        timeoutMs: 5000,
        signal
      });

      if (!versionRes.ok) {
        return {
          available: false,
          baseUrl: this.baseUrl,
          version: null,
          models: [],
          errorMessage: `Ollama responded with HTTP ${versionRes.status}`,
          guidance:
            'Kiểm tra lại dịch vụ Ollama (`ollama serve`) hoặc cấu hình `LKA_OLLAMA_BASE_URL`.'
        };
      }

      const versionData = (await versionRes.json()) as { version?: string };
      const models = await this.listModels(signal);

      return {
        available: true,
        baseUrl: this.baseUrl,
        version: versionData.version ?? 'unknown',
        models,
        errorMessage: null,
        guidance:
          models.length === 0
            ? 'Ollama đang hoạt động nhưng chưa có model nào. Chạy `ollama pull qwen3:4b` (hoặc `qwen3:1.7b` cho máy nhẹ) để bắt đầu.'
            : null
      };
    } catch (err) {
      if (err instanceof ExecutionCancelledError) {
        throw err;
      }
      const unavailable =
        err instanceof OllamaUnavailableError
          ? err
          : new OllamaUnavailableError(this.baseUrl, err);
      return {
        available: false,
        baseUrl: this.baseUrl,
        version: null,
        models: [],
        errorMessage: unavailable.message,
        guidance: unavailable.userGuidance
      };
    }
  }

  public async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const res = await this.request('/api/tags', {
      method: 'GET',
      timeoutMs: 10_000,
      signal
    });

    if (!res.ok) {
      throw new OllamaUnavailableError(this.baseUrl);
    }

    const body = (await res.json()) as OllamaTagsResponse;
    return (body.models ?? []).map((m) => ({
      name: m.name,
      sizeBytes: m.size,
      digest: m.digest,
      family: m.details?.family ?? null,
      parameterSize: m.details?.parameter_size ?? null,
      quantizationLevel: m.details?.quantization_level ?? null,
      modifiedAt: m.modified_at
    }));
  }

  public async hasModel(modelName: string, signal?: AbortSignal): Promise<boolean> {
    const models = await this.listModels(signal);
    const targetNormalized = normalizeModelTag(modelName);
    return models.some(
      (m) => m.name === modelName || normalizeModelTag(m.name) === targetNormalized
    );
  }

  public async pullModel(options: PullModelOptions): Promise<void> {
    if (!options.confirmedByUser) {
      throw new ConsentRequiredError(
        `pullModel(${options.model})`,
        `Không tự động tải model "${options.model}" khi chưa có sự đồng ý của người dùng. Hãy xác nhận rõ ràng hoặc chạy \`ollama pull ${options.model}\`.`
      );
    }

    const res = await this.request('/api/pull', {
      method: 'POST',
      body: JSON.stringify({ name: options.model, stream: true }),
      timeoutMs: 600_000,
      signal: options.signal
    });

    if (!res.ok || !res.body) {
      throw new OllamaUnavailableError(this.baseUrl);
    }

    let completed = false;
    for await (const line of this.readNdjsonLines(res.body, options.signal)) {
      const parsed = JSON.parse(line) as {
        status?: string;
        completed?: number;
        total?: number;
        error?: string;
      };
      if (parsed.error) {
        throw new ModelNotFoundError(options.model);
      }
      if (parsed.status === 'success') completed = true;
      if (options.onProgress && parsed.status) {
        options.onProgress(parsed.status, parsed.completed, parsed.total);
      }
    }
    if (!completed) throw new Error('Model download ended before completion.');
  }

  public async generate(options: ChatCompletionOptions): Promise<ChatCompletionResult> {
    const startedAt = Date.now();
    const res = await this.request('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        stream: false,
        // Qwen3 templates can emit untagged reasoning as content with think:false.
        // Request the structured thinking channel and never forward that channel.
        think: /(?:^|\/)qwen3(?::|$)/i.test(options.model),
        options: {
          temperature: options.temperature ?? 0.2,
          num_ctx: options.contextLength ?? 8192,
          num_predict: options.maxOutputTokens ?? 1024
        }
      }),
      timeoutMs: options.timeoutMs ?? this.defaultTimeoutMs,
      signal: options.signal
    });

    await this.assertChatResponseOk(res, options.model);
    const data = (await res.json()) as OllamaChatChunk;
    if (data.error) {
      if (data.error.toLowerCase().includes('not found')) {
        throw new ModelNotFoundError(options.model);
      }
      throw new OllamaUnavailableError(this.baseUrl, new Error(data.error));
    }

    if (data.done_reason === 'length') throw new Error('Model output reached the token limit before completion. Request a shorter answer or increase the output limit.');
    const rawContent = data.message?.content ?? '';
    if (!stripThinkingTags(rawContent)) throw new Error('Model returned no final answer. Increase the output token limit or use a non-thinking model.');
    return {
      content: stripThinkingTags(rawContent),
      model: data.model ?? options.model,
      promptTokens: data.prompt_eval_count ?? null,
      completionTokens: data.eval_count ?? null,
      durationMs: Date.now() - startedAt
    };
  }

  public async *stream(
    options: ChatCompletionOptions
  ): AsyncGenerator<ChatStreamDelta, void, unknown> {
    const res = await this.request('/api/chat', {
      method: 'POST',
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        stream: true,
        // Qwen3 templates can emit untagged reasoning as content with think:false.
        // Request the structured thinking channel and never forward that channel.
        think: /(?:^|\/)qwen3(?::|$)/i.test(options.model),
        options: {
          temperature: options.temperature ?? 0.2,
          num_ctx: options.contextLength ?? 8192,
          num_predict: options.maxOutputTokens ?? 1024
        }
      }),
      timeoutMs: options.timeoutMs ?? this.defaultTimeoutMs,
      signal: options.signal
    });

    await this.assertChatResponseOk(res, options.model);
    if (!res.body) throw new Error('Model response has no stream body.');

    const filter = new StreamingThinkingFilter();
    let hasAnswer = false;

    for await (const line of this.readNdjsonLines(res.body, options.signal)) {
      const chunk = JSON.parse(line) as OllamaChatChunk;
      if (chunk.error) {
        if (chunk.error.toLowerCase().includes('not found')) {
          throw new ModelNotFoundError(options.model);
        }
        throw new OllamaUnavailableError(this.baseUrl, new Error(chunk.error));
      }

      const rawDelta = chunk.message?.content ?? '';
      const visibleDelta = filter.push(rawDelta);

      if (visibleDelta.length > 0) {
        hasAnswer = true;
        yield {
          token: visibleDelta,
          done: false
        };
      }

      if (chunk.done) {
        if (chunk.done_reason === 'length') throw new Error('Model output reached the token limit before completion. Request a shorter answer or increase the output limit.');
        const tail = filter.flush();
        if (tail.length > 0) {
          hasAnswer = true;
          yield {
            token: tail,
            done: false
          };
        }
        if (!hasAnswer) throw new Error('Model returned no final answer. Increase the output token limit or use a non-thinking model.');
        yield {
          token: '',
          done: true,
          promptTokens: chunk.prompt_eval_count ?? null,
          completionTokens: chunk.eval_count ?? null
        };
        return;
      }
    }
    throw new Error('Model stream ended before completion.');
  }

  private async assertChatResponseOk(res: Response, model: string): Promise<void> {
    if (res.ok) {
      return;
    }
    let errorBody = '';
    try {
      errorBody = await res.text();
    } catch {
      // ignore body parse failure
    }
    if (res.status === 404 || errorBody.toLowerCase().includes('not found')) {
      throw new ModelNotFoundError(model);
    }
    throw new OllamaUnavailableError(
      this.baseUrl,
      new Error(`HTTP ${res.status}: ${errorBody}`)
    );
  }

  private async request(
    endpoint: string,
    params: {
      method: 'GET' | 'POST';
      body?: string;
      timeoutMs: number;
      signal?: AbortSignal;
    }
  ): Promise<Response> {
    if (params.signal?.aborted) {
      throw new ExecutionCancelledError();
    }

    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), params.timeoutMs);

    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutController.signal])
      : timeoutController.signal;

    try {
      const response = await this.fetchFn(`${this.baseUrl}${endpoint}`, {
        redirect: 'error',
        method: params.method,
        headers: params.body ? { 'Content-Type': 'application/json' } : undefined,
        body: params.body,
        signal: combinedSignal
      });
      if (!response.body) {
        clearTimeout(timer);
        return response;
      }
      const reader = response.body.getReader();
      const cleanup = () => {
        clearTimeout(timer);
        combinedSignal.removeEventListener('abort', abort);
      };
      let abort: () => void;
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          abort = () => {
            cleanup();
            controller.error(params.signal?.aborted
              ? new ExecutionCancelledError()
              : new ExecutionTimeoutError(params.timeoutMs));
            void reader.cancel().catch(() => {});
          };
          combinedSignal.addEventListener('abort', abort, { once: true });
          if (combinedSignal.aborted) abort();
        },
        async pull(controller) {
          try {
            const { value, done } = await reader.read();
            if (combinedSignal.aborted) return;
            if (done) {
              cleanup();
              reader.releaseLock();
              controller.close();
            } else controller.enqueue(value);
          } catch (error) {
            cleanup();
            controller.error(error);
          }
        },
        async cancel(reason) {
          cleanup();
          await reader.cancel(reason);
          reader.releaseLock();
        }
      });
      return new Response(body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers
      });
    } catch (err) {
      clearTimeout(timer);
      if (params.signal?.aborted) {
        throw new ExecutionCancelledError();
      }
      if (timeoutController.signal.aborted) {
        throw new ExecutionTimeoutError(params.timeoutMs);
      }
      throw new OllamaUnavailableError(this.baseUrl, err);
    }
  }

  private async *readNdjsonLines(
    stream: ReadableStream<Uint8Array>,
    signal?: AbortSignal
  ): AsyncGenerator<string, void, unknown> {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        if (signal?.aborted) {
          throw new ExecutionCancelledError();
        }
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        buffer += decoder.decode(value, { stream: true });
        let newlineIdx = buffer.indexOf('\n');
        while (newlineIdx !== -1) {
          const line = buffer.slice(0, newlineIdx).trim();
          buffer = buffer.slice(newlineIdx + 1);
          if (line.length > 0) {
            yield line;
          }
          newlineIdx = buffer.indexOf('\n');
        }
      }

      buffer += decoder.decode();
      const tail = buffer.trim();
      if (tail.length > 0) {
        yield tail;
      }
    } catch (err) {
      if (signal?.aborted || err instanceof ExecutionCancelledError) {
        throw new ExecutionCancelledError();
      }
      throw err;
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
}
