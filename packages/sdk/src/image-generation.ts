import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import {
  ImageGenerationSchema,
  ImageIdSchema,
  GeneratedImageSchema,
  LkaError,
  NotFoundError,
  SecurityError,
  type ImageGenerationInput,
  type ImageGenerationJob,
  type ImageGenerationProvider,
  type GeneratedImage
} from '@zinh8803/shared';

export class ImageGenerationService {
  private readonly directory: string;
  private readonly jobs = new Map<string, ImageGenerationJob>();
  private active: { id: string; controller: AbortController } | null = null;
  constructor(
    dataDir: string,
    private readonly provider: ImageGenerationProvider,
    private readonly timeoutMs = 30 * 60 * 1000
  ) {
    this.directory = path.join(dataDir, 'generated-images');
  }
  async checkStatus(signal?: AbortSignal) {
    return {
      ...(await this.provider.checkStatus(signal)),
      activeJob: this.active ? this.getJob(this.active.id) : null
    };
  }
  getJob(id: string): ImageGenerationJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundError('Image job', id);
    return structuredClone(job);
  }
  start(input: ImageGenerationInput): ImageGenerationJob {
    const settings = ImageGenerationSchema.parse(input);
    if (this.active)
      throw new LkaError({
        code: 'IMAGE_BUSY',
        message: 'An image request is already active. Wait for it to finish.',
        statusCode: 409
      });
    const id = randomUUID();
    const job: ImageGenerationJob = {
      id,
      status: 'generating',
      createdAt: new Date().toISOString(),
      image: null,
      error: null
    };
    const controller = new AbortController();
    this.jobs.set(id, job);
    this.active = { id, controller };
    // Completed metadata persists on disk; retain only a bounded recent job cache.
    while (this.jobs.size > 50) this.jobs.delete(this.jobs.keys().next().value!);
    void this.execute(
      job,
      { ...settings, seed: settings.seed ?? randomInt(0, 4294967296) },
      controller
    );
    return structuredClone(job);
  }
  cancel(id: string): ImageGenerationJob {
    const job = this.jobs.get(id);
    if (!job) throw new NotFoundError('Image job', id);
    if (this.active?.id === id && job.status === 'generating') this.active.controller.abort();
    return structuredClone(job);
  }
  private async execute(
    job: ImageGenerationJob,
    settings: GeneratedImage['settings'],
    controller: AbortController
  ): Promise<void> {
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(this.timeoutMs)]);
    const file = this.file(job.id, 'png');
    const metadata = this.file(job.id, 'json');
    try {
      signal.throwIfAborted();
      await this.assertSafePath();
      await mkdir(this.directory, { recursive: true });
      await this.assertSafePath();
      const existing = await readdir(this.directory);
      if (existing.filter((name) => name.endsWith('.json')).length >= 200)
        throw new LkaError({
          code: 'IMAGE_STORAGE_LIMIT',
          message:
            'The gallery holds up to 200 images. Delete older images before generating more.',
          statusCode: 409
        });
      signal.throwIfAborted();
      const bytes = await this.provider.generate(settings, signal);
      signal.throwIfAborted();
      if (!bytes.byteLength || bytes.byteLength > 16 * 1024 * 1024)
        throw new Error('Invalid provider output');
      const image: GeneratedImage = {
        id: job.id,
        createdAt: job.createdAt,
        settings,
        sizeBytes: bytes.byteLength
      };
      await this.assertSafePath(file);
      await this.assertSafePath(`${metadata}.tmp`);
      await this.assertSafePath(metadata);
      await writeFile(file, bytes, { flag: 'wx' });
      await writeFile(`${metadata}.tmp`, JSON.stringify(image), { flag: 'wx' });
      signal.throwIfAborted();
      await rename(`${metadata}.tmp`, metadata);
      job.image = image;
      job.status = 'completed';
    } catch (error) {
      await Promise.all(
        [file, metadata, `${metadata}.tmp`].map((target) =>
          this.assertSafePath(target).then(() => rm(target, { force: true })).catch(() => {})
        )
      );
      job.status = controller.signal.aborted ? 'cancelled' : 'failed';
      job.error = signal.aborted
        ? 'Stopped waiting or timed out. ComfyUI may still be running this request; check its queue before retrying.'
        : error instanceof LkaError
          ? error.message
          : 'Image generation failed. Check the local engine and available disk space.';
    } finally {
      if (this.active?.id === job.id) this.active = null;
    }
  }
  // The data directory and ancestors are trusted. Reject existing links;
  // this does not provide race-free traversal against a hostile local writer.
  private async assertSafePath(filename?: string): Promise<void> {
    for (const target of filename ? [this.directory, filename] : [this.directory]) {
      try {
        if ((await lstat(target)).isSymbolicLink()) {
          throw new SecurityError('Symlinks are forbidden inside generated image storage.');
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue;
        throw error;
      }
    }
  }
  private file(id: string, extension: 'png' | 'json'): string {
    return path.join(this.directory, `${ImageIdSchema.parse(id)}.${extension}`);
  }
  async get(id: string): Promise<GeneratedImage> {
    try {
      const filename = this.file(id, 'json');
      await this.assertSafePath(filename);
      // JSON escaping can use six bytes per accepted UTF-16 code unit.
      // Keep a bounded read while allowing the full prompt/negative-prompt limits.
      if ((await stat(filename)).size > 64 * 1024) throw new Error('Oversized metadata');
      const value = GeneratedImageSchema.parse(JSON.parse(await readFile(filename, 'utf8')));
      if (value.id !== id) throw new Error('Mismatched metadata');
      return value;
    } catch {
      throw new NotFoundError('Generated image', id);
    }
  }
  async list(): Promise<GeneratedImage[]> {
    await this.assertSafePath();
    const entries = await readdir(this.directory).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return [];
      throw error;
    });
    const images = await Promise.all(
      entries
        .filter((name) => /^[a-f0-9-]{36}\.json$/u.test(name))
        .map((name) => this.get(name.slice(0, -5)).catch(() => null))
    );
    return images
      .filter((image): image is GeneratedImage => image !== null)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async read(id: string): Promise<Uint8Array> {
    const image = await this.get(id);
    const filename = this.file(id, 'png');
    await this.assertSafePath(filename);
    try {
      if ((await stat(filename)).size !== image.sizeBytes)
        throw new NotFoundError('Generated image', id);
      return new Uint8Array(await readFile(filename));
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
        throw new NotFoundError('Generated image', id);
      throw error;
    }
  }
  async delete(id: string): Promise<void> {
    await this.get(id);
    await this.assertSafePath(this.file(id, 'png'));
    await this.assertSafePath(this.file(id, 'json'));
    await rm(this.file(id, 'png'), { force: true });
    await rm(this.file(id, 'json'), { force: true });
  }
  close(): void {
    this.active?.controller.abort();
  }
}
