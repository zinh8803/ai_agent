import {
  type EmbeddingOptions,
  type EmbeddingProvider,
  type EmbeddingResult,
  ExecutionCancelledError,
  ExecutionTimeoutError,
  ModelNotFoundError,
  OllamaUnavailableError,
  ValidationError,
  normalizeTextNfc,
  normalizeLocalOllamaUrl,
  sha256Hex
} from '@zinh8803/shared';

export interface OllamaEmbeddingProviderConfig {
  baseUrl?: string;
  defaultModel?: string;
  defaultTimeoutMs?: number;
  batchSize?: number;
  maxCacheEntries?: number;
  fetchFn?: typeof fetch;
}

interface OllamaEmbedResponse {
  model?: string;
  embeddings?: number[][];
  error?: string;
}

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  public readonly name = 'ollama-embedding';
  private readonly baseUrl: string;
  private readonly defaultTimeoutMs: number;
  private readonly batchSize: number;
  private readonly maxCacheEntries: number;
  private readonly fetchFn: typeof fetch;
  private readonly cache = new Map<string, number[]>();

  constructor(config: OllamaEmbeddingProviderConfig = {}) {
    const rawUrl = config.baseUrl ?? process.env.LKA_OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
    this.baseUrl = normalizeLocalOllamaUrl(rawUrl);
    this.defaultTimeoutMs = config.defaultTimeoutMs ?? 120_000;
    this.batchSize = Math.max(1, config.batchSize ?? 32);
    this.maxCacheEntries = Math.max(0, config.maxCacheEntries ?? 2048);
    this.fetchFn = config.fetchFn ?? globalThis.fetch;
  }

  public async embed(options: EmbeddingOptions): Promise<EmbeddingResult> {
    if (options.signal?.aborted) {
      throw new ExecutionCancelledError();
    }

    const model = options.model.trim();
    if (!model) {
      throw new ValidationError('Embedding model name must not be empty.');
    }

    if (options.texts.length === 0) {
      return {
        model,
        dimensions: 0,
        embeddings: []
      };
    }

    const normalizedTexts = options.texts.map((t) => normalizeTextNfc(t));
    const finalEmbeddings: Array<number[] | undefined> = new Array(normalizedTexts.length);
    const uncachedIndices: number[] = [];

    // 1. Check LRU embedding cache first
    for (let i = 0; i < normalizedTexts.length; i++) {
      const key = this.makeCacheKey(model, normalizedTexts[i]!);
      const hit = this.cache.get(key);
      if (hit) {
        // Refresh LRU order
        this.cache.delete(key);
        this.cache.set(key, hit);
        finalEmbeddings[i] = hit;
      } else {
        uncachedIndices.push(i);
      }
    }

    // 2. Fetch uncached embeddings in bounded batches
    for (let start = 0; start < uncachedIndices.length; start += this.batchSize) {
      if (options.signal?.aborted) {
        throw new ExecutionCancelledError();
      }

      const sliceIndices = uncachedIndices.slice(start, start + this.batchSize);
      const batchInputs = sliceIndices.map((idx) => normalizedTexts[idx]!);
      const batchVectors = await this.fetchBatchEmbeddings({
        model,
        inputs: batchInputs,
        timeoutMs: options.timeoutMs ?? this.defaultTimeoutMs,
        signal: options.signal
      });

      if (batchVectors.length !== sliceIndices.length) {
        throw new OllamaUnavailableError(
          this.baseUrl,
          new Error(
            `Expected ${sliceIndices.length} embeddings from Ollama, received ${batchVectors.length}.`
          )
        );
      }

      for (let j = 0; j < sliceIndices.length; j++) {
        const originalIdx = sliceIndices[j]!;
        const vec = batchVectors[j]!;
        finalEmbeddings[originalIdx] = vec;
        this.saveToCache(this.makeCacheKey(model, normalizedTexts[originalIdx]!), vec);
      }
    }

    const resolved = finalEmbeddings as number[][];
    const dimensions = resolved[0]?.length ?? 0;

    return {
      model,
      dimensions,
      embeddings: resolved
    };
  }

  public clearCache(): void {
    this.cache.clear();
  }

  public getCacheSize(): number {
    return this.cache.size;
  }

  private makeCacheKey(model: string, text: string): string {
    return `${model}:${sha256Hex(text)}`;
  }

  private saveToCache(key: string, vector: number[]): void {
    if (this.maxCacheEntries === 0) {
      return;
    }
    if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, vector);
  }

  private async fetchBatchEmbeddings(params: {
    model: string;
    inputs: string[];
    timeoutMs: number;
    signal?: AbortSignal;
  }): Promise<number[][]> {
    const timeoutController = new AbortController();
    const timer = setTimeout(() => timeoutController.abort(), params.timeoutMs);
    const combinedSignal = params.signal
      ? AbortSignal.any([params.signal, timeoutController.signal])
      : timeoutController.signal;

    try {
      const res = await this.fetchFn(`${this.baseUrl}/api/embed`, {
        redirect: 'error',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: params.model,
          input: params.inputs
        }),
        signal: combinedSignal
      });

      if (!res.ok) {
        let errorText = '';
        try {
          errorText = await res.text();
        } catch {
          // ignore
        }
        if (res.status === 404 || errorText.toLowerCase().includes('not found')) {
          throw new ModelNotFoundError(params.model);
        }
        throw new OllamaUnavailableError(
          this.baseUrl,
          new Error(`HTTP ${res.status}: ${errorText}`)
        );
      }

      const data = (await res.json()) as OllamaEmbedResponse;
      if (data.error) {
        if (data.error.toLowerCase().includes('not found')) {
          throw new ModelNotFoundError(params.model);
        }
        throw new OllamaUnavailableError(this.baseUrl, new Error(data.error));
      }

      return data.embeddings ?? [];
    } catch (err) {
      if (params.signal?.aborted) {
        throw new ExecutionCancelledError();
      }
      if (timeoutController.signal.aborted) {
        throw new ExecutionTimeoutError(params.timeoutMs);
      }
      if (err instanceof ModelNotFoundError || err instanceof OllamaUnavailableError) {
        throw err;
      }
      throw new OllamaUnavailableError(this.baseUrl, err);
    } finally {
      clearTimeout(timer);
    }
  }
}
