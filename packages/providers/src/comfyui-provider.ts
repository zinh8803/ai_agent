import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { z } from 'zod';
import {
  LkaError,
  normalizeLocalOllamaUrl,
  ImageGenerationSchema,
  type ImageGenerationProvider,
  type ImageGenerationSettings,
  type ImageProviderStatus
} from '@zinh8803/shared';

const MAX_RESPONSE = 16 * 1024 * 1024;
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
export function isPng(bytes: Uint8Array): boolean {
  return bytes.length >= 24 && pngSignature.every((byte, index) => bytes[index] === byte);
}
const failure = (code: string, message: string) => new LkaError({ code, message, statusCode: 502 });
const imageOutput = z.object({
  filename: z.string().min(1).max(250),
  subfolder: z.string().max(250).default(''),
  type: z.literal('output')
});

/** Fixed SD1.x/SDXL checkpoint workflow; no client-supplied nodes, URLs or code. */
export function imageWorkflow(input: ImageGenerationSettings, prefix: string) {
  return {
    '1': { class_type: 'CheckpointLoaderSimple', inputs: { ckpt_name: input.checkpoint } },
    '2': { class_type: 'CLIPTextEncode', inputs: { text: input.prompt, clip: ['1', 1] } },
    '3': { class_type: 'CLIPTextEncode', inputs: { text: input.negativePrompt, clip: ['1', 1] } },
    '4': {
      class_type: 'EmptyLatentImage',
      inputs: { width: input.width, height: input.height, batch_size: 1 }
    },
    '5': {
      class_type: 'KSampler',
      inputs: {
        model: ['1', 0],
        positive: ['2', 0],
        negative: ['3', 0],
        latent_image: ['4', 0],
        seed: input.seed,
        steps: input.steps,
        cfg: 7,
        sampler_name: 'euler',
        scheduler: 'normal',
        denoise: 1
      }
    },
    '6': { class_type: 'VAEDecode', inputs: { samples: ['5', 0], vae: ['1', 2] } },
    '7': { class_type: 'SaveImage', inputs: { filename_prefix: prefix, images: ['6', 0] } }
  };
}

export class ComfyUiImageProvider implements ImageGenerationProvider {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private readonly pollMs: number;
  constructor(options: { baseUrl?: string; fetchFn?: typeof fetch; pollMs?: number } = {}) {
    try {
      this.baseUrl = normalizeLocalOllamaUrl(
        options.baseUrl ?? process.env.LKA_COMFYUI_BASE_URL ?? 'http://127.0.0.1:8188'
      );
    } catch {
      throw failure(
        'INVALID_IMAGE_ENDPOINT',
        'ComfyUI must use a loopback URL without credentials, path, query or fragment.'
      );
    }
    this.fetchFn = options.fetchFn ?? fetch;
    this.pollMs = options.pollMs ?? 1500;
  }
  private async request(
    endpoint: string,
    signal?: AbortSignal,
    body?: unknown
  ): Promise<Uint8Array> {
    const combined = AbortSignal.any([AbortSignal.timeout(15000), ...(signal ? [signal] : [])]);
    try {
      const response = await this.fetchFn(`${this.baseUrl}${endpoint}`, {
        method: body === undefined ? 'GET' : 'POST',
        redirect: 'error',
        signal: combined,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw failure(
          'IMAGE_ENGINE_ERROR',
          `ComfyUI returned HTTP ${response.status}. Check the engine and selected checkpoint.`
        );
      }
      if (Number(response.headers.get('Content-Length')) > MAX_RESPONSE) {
        await response.body?.cancel();
        throw failure('IMAGE_RESPONSE_LIMIT', 'ComfyUI response exceeds 16 MiB.');
      }
      const reader = response.body?.getReader();
      if (!reader) throw failure('IMAGE_ENGINE_ERROR', 'ComfyUI returned an empty response.');
      const parts: Uint8Array[] = [];
      let length = 0;
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          length += value.length;
          if (length > MAX_RESPONSE) {
            await reader.cancel();
            throw failure('IMAGE_RESPONSE_LIMIT', 'ComfyUI response exceeds 16 MiB.');
          }
          parts.push(value);
        }
      } finally {
        reader.releaseLock();
      }
      const result = new Uint8Array(length);
      let offset = 0;
      for (const part of parts) {
        result.set(part, offset);
        offset += part.length;
      }
      return result;
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      if (error instanceof LkaError) throw error;
      throw failure(
        'IMAGE_ENGINE_UNAVAILABLE',
        'Cannot reach local ComfyUI. Start it on 127.0.0.1:8188, then retry.'
      );
    }
  }
  private async json(endpoint: string, signal?: AbortSignal, body?: unknown): Promise<unknown> {
    try {
      return JSON.parse(new TextDecoder().decode(await this.request(endpoint, signal, body)));
    } catch (error) {
      if (error instanceof SyntaxError)
        throw failure('IMAGE_ENGINE_ERROR', 'ComfyUI returned invalid JSON.');
      throw error;
    }
  }
  async checkStatus(signal?: AbortSignal): Promise<ImageProviderStatus> {
    try {
      const value = z
        .object({
          CheckpointLoaderSimple: z.object({
            input: z.object({
              required: z.object({ ckpt_name: z.tuple([z.array(z.string())]).rest(z.unknown()) })
            })
          })
        })
        .parse(await this.json('/object_info/CheckpointLoaderSimple', signal));
      const checkpoints = value.CheckpointLoaderSimple.input.required.ckpt_name[0].filter(
        (checkpoint) => ImageGenerationSchema.shape.checkpoint.safeParse(checkpoint).success
      );
      return {
        available: true,
        checkpoints,
        message: checkpoints.length
          ? null
          : 'Add a compatible SD1.x/SDXL .safetensors checkpoint to ComfyUI/models/checkpoints.'
      };
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      return {
        available: false,
        checkpoints: [],
        message:
          error instanceof LkaError ? error.message : 'ComfyUI checkpoint API is not compatible.'
      };
    }
  }
  async generate(input: ImageGenerationSettings, signal: AbortSignal): Promise<Uint8Array> {
    const parsed = ImageGenerationSchema.parse(input);
    const status = await this.checkStatus(signal);
    if (!status.available || !status.checkpoints.includes(input.checkpoint))
      throw failure(
        'IMAGE_MODEL_UNAVAILABLE',
        status.message ??
          'The selected local checkpoint is no longer available. Refresh the model list.'
      );
    let promptId: string | undefined;
    let completed = false;
    try {
      const prefix = `lka_${randomUUID()}`;
      const queued = z.object({ prompt_id: z.string().uuid() }).parse(
        await this.json('/prompt', signal, {
          prompt: imageWorkflow({ ...parsed, seed: input.seed }, prefix),
          client_id: randomUUID()
        })
      );
      promptId = queued.prompt_id;
      while (true) {
        signal.throwIfAborted();
        const history = z
          .record(
            z.string(),
            z.object({
              status: z.object({ completed: z.boolean(), status_str: z.string() }).optional(),
              outputs: z.record(z.string(), z.object({ images: z.array(imageOutput).optional() })).default({})
            })
          )
          .parse(await this.json(`/history/${promptId}`, signal));
        const item = history[promptId];
        if (item?.status?.status_str === 'error')
          throw failure(
            'IMAGE_GENERATION_FAILED',
            'ComfyUI could not generate the image. Check model compatibility, memory and the local engine log.'
          );
        const output = item?.outputs['7']?.images?.[0];
        if (item?.status?.completed) {
          if (
            !output ||
            !output.filename.startsWith(prefix) ||
            !output.filename.endsWith('.png') ||
            Array.from(output.filename).some(
              (character) => character.charCodeAt(0) < 32 || '\\/'.includes(character)
            ) ||
            output.filename.includes('..') ||
            output.subfolder !== ''
          )
            throw failure(
              'INVALID_IMAGE_OUTPUT',
              'ComfyUI did not return the expected generated PNG.'
            );
          const query = new URLSearchParams({
            filename: output.filename,
            subfolder: '',
            type: 'output'
          });
          const bytes = await this.request(`/view?${query}`, signal);
          if (!isPng(bytes))
            throw failure('INVALID_IMAGE_OUTPUT', 'ComfyUI output is not a PNG image.');
          const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
          if (view.getUint32(16) !== input.width || view.getUint32(20) !== input.height)
            throw failure(
              'INVALID_IMAGE_OUTPUT',
              'Generated image dimensions do not match the request.'
            );
          completed = true;
          return bytes;
        }
        await delay(this.pollMs, undefined, { signal });
      }
    } finally {
      if (promptId && !completed) {
        // Never use global /interrupt: old engines could stop another user's job.
        await this.request(`/api/jobs/${promptId}/cancel`, undefined, {}).catch(() => {});
        await this.request('/queue', undefined, { delete: [promptId] }).catch(() => {});
      }
    }
  }
}
