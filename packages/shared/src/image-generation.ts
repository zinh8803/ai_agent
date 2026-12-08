import { z } from 'zod';

export const ImageGenerationSchema = z
  .object({
    prompt: z.string().trim().min(1).max(4000),
    negativePrompt: z.string().trim().max(2000).default(''),
    checkpoint: z
      .string()
      .min(1)
      .max(240)
      .refine(
        (value) =>
          value.endsWith('.safetensors') &&
          !value.includes('..') &&
          !value.startsWith('/') &&
          !Array.from(value).some(
            (character) => character.charCodeAt(0) < 32 || '\\:'.includes(character)
          ),
        'Select a local safetensors checkpoint'
      ),
    width: z.number().int().min(256).max(1024).multipleOf(64).default(512),
    height: z.number().int().min(256).max(1024).multipleOf(64).default(512),
    steps: z.number().int().min(1).max(40).default(20),
    seed: z.number().int().min(0).max(4294967295).optional()
  })
  .strict();
export type ImageGenerationInput = z.input<typeof ImageGenerationSchema>;
export const ImageIdSchema = z.string().uuid();
export const GeneratedImageSchema = z.object({
  id: ImageIdSchema,
  createdAt: z.string().datetime(),
  settings: ImageGenerationSchema.extend({ seed: z.number().int().min(0).max(4294967295) }),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(16 * 1024 * 1024)
});
export type ImageGenerationSettings = z.output<typeof ImageGenerationSchema> & { seed: number };
export interface ImageProviderStatus {
  available: boolean;
  checkpoints: string[];
  message: string | null;
}
export interface ImageGenerationProvider {
  checkStatus(signal?: AbortSignal): Promise<ImageProviderStatus>;
  generate(input: ImageGenerationSettings, signal: AbortSignal): Promise<Uint8Array>;
}
export interface GeneratedImage {
  id: string;
  createdAt: string;
  settings: ImageGenerationSettings;
  sizeBytes: number;
}
export interface ImageGenerationJob {
  id: string;
  status: 'generating' | 'completed' | 'failed' | 'cancelled';
  createdAt: string;
  image: GeneratedImage | null;
  error: string | null;
}
