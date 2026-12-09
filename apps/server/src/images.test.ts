import { mkdtemp, rm } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it, vi } from 'vitest';
import { LocalKnowledgeRuntime, type ImageGenerationJob } from '@zinh8803/sdk';
import { createApp } from './app.js';

it('protects the image lifecycle and files with existing auth/origin rules', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'lka-image-http-'));
  const generate = vi.fn(async () => new Uint8Array([137, 80, 78, 71]));
  const runtime = new LocalKnowledgeRuntime({
    dataDir: dir,
    dbPath: ':memory:',
    imageProvider: {
      async checkStatus() {
        return { available: true, checkpoints: ['local.safetensors'], message: null };
      },
      generate
    }
  });
  const app = createApp(runtime, { token: 'test-image-token' });
  const headers = { Authorization: 'Bearer test-image-token', 'Content-Type': 'application/json' };
  try {
    expect((await app.request('/api/images/status')).status).toBe(401);
    expect(
      (
        await app.request('/api/images', {
          headers: { ...headers, Origin: 'https://evil.example' }
        })
      ).status
    ).toBe(403);
    expect(
      (
        await app.request('/api/images/jobs', {
          method: 'POST',
          headers,
          body: JSON.stringify({ prompt: 'test', checkpoint: 'local.safetensors', workflow: {} })
        })
      ).status
    ).toBe(400);
    const started = await app.request('/api/images/jobs', {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: 'test', checkpoint: 'local.safetensors', seed: 4 })
    });
    expect(started.status).toBe(202);
    let job = (await started.json()) as ImageGenerationJob;
    for (let i = 0; i < 100 && job.status === 'generating'; i++) {
      await delay(5);
      job = (await (
        await app.request(`/api/images/jobs/${job.id}`, { headers })
      ).json()) as ImageGenerationJob;
    }
    expect(job.status).toBe('completed');
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate.mock.calls[0]?.length).toBe(2);
    expect((await app.request(`/api/images/${job.id}/file`)).status).toBe(401);
    const image = await app.request(`/api/images/${job.id}/file`, { headers });
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(image.headers.get('cache-control')).toBe('no-store');
    expect(await (await app.request('/api/images', { headers })).json()).toHaveLength(1);
    expect((await app.request(`/api/images/${job.id}`, { method: 'DELETE', headers })).status).toBe(
      200
    );
    expect((await app.request(`/api/images/${job.id}/file`, { headers })).status).toBe(404);
  } finally {
    runtime.close();
    await rm(dir, { recursive: true, force: true });
  }
});
