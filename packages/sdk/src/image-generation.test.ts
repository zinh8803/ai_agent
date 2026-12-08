import { mkdtemp, rm, rename, symlink, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, expect, it, vi } from 'vitest';
import type { ImageGenerationProvider, ImageGenerationJob } from '@zinh8803/shared';
import { ImageGenerationService } from './image-generation.js';

const dirs: string[] = [];
afterEach(async () => {
  for (const dir of dirs.splice(0)) await rm(dir, { recursive: true, force: true });
});
const input = { prompt: 'A forest', checkpoint: 'local.safetensors' };
async function setup(generate: ImageGenerationProvider['generate'], timeout = 1000) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-images-'));
  dirs.push(dir);
  const provider: ImageGenerationProvider = {
    async checkStatus() {
      return { available: true, checkpoints: ['local.safetensors'], message: null };
    },
    generate
  };
  return { dir, provider, service: new ImageGenerationService(dir, provider, timeout) };
}
async function finish(service: ImageGenerationService, id: string): Promise<ImageGenerationJob> {
  for (let count = 0; count < 200; count++) {
    const job = service.getJob(id);
    if (job.status !== 'generating') return job;
    await delay(5);
  }
  throw new Error('Job did not finish');
}
it('persists image metadata and bytes, restores the gallery and deletes only the selected image', async () => {
  const { service, dir, provider } = await setup(async () => new Uint8Array([1, 2, 3]));
  const job = service.start({ ...input, seed: 42 });
  expect(() => service.start(input)).toThrow('already active');
  const completed = await finish(service, job.id);
  expect(completed).toMatchObject({
    status: 'completed',
    image: { settings: { seed: 42, width: 512, steps: 20 } }
  });
  const reopened = new ImageGenerationService(dir, provider);
  expect(await reopened.list()).toEqual([completed.image]);
  expect(await reopened.read(job.id)).toEqual(new Uint8Array([1, 2, 3]));
  await expect(reopened.read('../private')).rejects.toThrow();
  await reopened.delete(job.id);
  expect(await reopened.list()).toEqual([]);
  await expect(reopened.read(job.id)).rejects.toThrow('not found');
});
it.each(['cancel', 'timeout', 'error'])(
  'handles %s without saving a false success or leaking raw errors',
  async (mode) => {
    const { service } = await setup(
      async (_input, signal) => {
        if (mode === 'error') throw new Error('SECRET provider message');
        await delay(1000, undefined, { signal });
        return new Uint8Array([1]);
      },
      mode === 'timeout' ? 10 : 2000
    );
    const job = service.start(input);
    if (mode === 'cancel') service.cancel(job.id);
    const result = await finish(service, job.id);
    expect(result.status).toBe(mode === 'cancel' ? 'cancelled' : 'failed');
    expect(result.image).toBeNull();
    expect(result.error).not.toContain('SECRET');
    expect(await service.list()).toEqual([]);
  }
);

it('can reopen metadata for every accepted prompt, including JSON-escaped characters', async () => {
  const { service, dir, provider } = await setup(async () => new Uint8Array([1]));
  const job = service.start({
    ...input,
    prompt: '\u0001'.repeat(4000),
    negativePrompt: '\u0002'.repeat(2000)
  });
  expect((await finish(service, job.id)).status).toBe('completed');
  const reopened = new ImageGenerationService(dir, provider);
  expect(await reopened.list()).toHaveLength(1);
  expect((await reopened.get(job.id)).settings.prompt).toHaveLength(4000);
});

it('returns not found when a persisted PNG is missing instead of exposing a filesystem error', async () => {
  const { service, dir } = await setup(async () => new Uint8Array([1]));
  const job = service.start(input);
  await finish(service, job.id);
  await rm(path.join(dir, 'generated-images', `${job.id}.png`));
  await expect(service.read(job.id)).rejects.toMatchObject({ code: 'NOT_FOUND', statusCode: 404 });
  await service.delete(job.id);
  expect(await service.list()).toEqual([]);
});

it('rejects a linked gallery directory without reading, deleting or writing outside it', async () => {
  const { service, dir } = await setup(async () => new Uint8Array([1, 2, 3]));
  const job = service.start(input);
  await finish(service, job.id);
  const gallery = path.join(dir, 'generated-images');
  const outside = path.join(dir, 'outside');
  await rename(gallery, outside);
  await symlink(outside, gallery, 'junction');
  await expect(service.read(job.id)).rejects.toThrow();
  await expect(service.delete(job.id)).rejects.toThrow();
  const next = service.start(input);
  expect((await finish(service, next.id)).status).toBe('failed');
  expect(await readFile(path.join(outside, `${job.id}.png`))).toEqual(Buffer.from([1, 2, 3]));
  await expect(readFile(path.join(outside, `${next.id}.png`))).rejects.toMatchObject({ code: 'ENOENT' });
});

it('rejects linked image files and leaves their target unchanged', async () => {
  const { service, dir } = await setup(async () => new Uint8Array([1, 2, 3]));
  const job = service.start(input);
  await finish(service, job.id);
  const file = path.join(dir, 'generated-images', `${job.id}.png`);
  const outside = path.join(dir, 'private');
  await writeFile(outside, 'abc');
  await rm(file);
  await symlink(outside, file);
  await expect(service.read(job.id)).rejects.toThrow();
  await expect(service.delete(job.id)).rejects.toThrow();
  expect(await readFile(outside, 'utf8')).toBe('abc');
});

it('does not call the provider when cancelled before generation starts', async () => {
  const generate = vi.fn<ImageGenerationProvider['generate']>(async () => new Uint8Array([1]));
  const { service } = await setup(generate);
  const job = service.start(input);
  service.cancel(job.id);
  expect((await finish(service, job.id)).status).toBe('cancelled');
  expect(generate).not.toHaveBeenCalled();
});
