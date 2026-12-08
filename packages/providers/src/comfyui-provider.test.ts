import { describe, expect, it, vi } from 'vitest';
import { ComfyUiImageProvider, imageWorkflow } from './comfyui-provider.js';
import { ImageGenerationSchema } from '@zinh8803/shared';

const input = {
  prompt: 'PRIVATE image prompt',
  checkpoint: 'local.safetensors',
  negativePrompt: '',
  width: 512,
  height: 512,
  steps: 20,
  seed: 7
};
const promptId = 'a582658f-53cb-4d6f-b52f-44cf43ce40c8';
const models = {
  CheckpointLoaderSimple: {
    input: { required: { ckpt_name: [['local.safetensors', 'unsafe.ckpt', '../bad.safetensors']] } }
  }
};
function png() {
  const bytes = new Uint8Array(24);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, 512);
  view.setUint32(20, 512);
  return bytes;
}
describe('local image provider', () => {
  it('rejects remote URLs and unbounded or executable workflow inputs', () => {
    for (const baseUrl of [
      'https://example.com',
      'http://192.168.0.1:8188',
      'http://localhost/proxy'
    ])
      expect(() => new ComfyUiImageProvider({ baseUrl })).toThrow('loopback');
    for (const patch of [
      { width: 4096 },
      { height: 513 },
      { steps: 1000 },
      { checkpoint: '../model.safetensors' },
      { checkpoint: 'model.ckpt' },
      { prompt: '' },
      { workflow: {} }
    ])
      expect(ImageGenerationSchema.safeParse({ ...input, ...patch }).success).toBe(false);
    const graph = imageWorkflow(input, 'lka_fixture');
    expect(Object.values(graph).map((node) => node.class_type)).toEqual([
      'CheckpointLoaderSimple',
      'CLIPTextEncode',
      'CLIPTextEncode',
      'EmptyLatentImage',
      'KSampler',
      'VAEDecode',
      'SaveImage'
    ]);
    expect(graph['4'].inputs.batch_size).toBe(1);
  });
  it('submits only app-owned nodes, polls its own job and fetches only its generated PNG', async () => {
    let prefix = '';
    let polls = 0;
    const fetchFn = vi.fn<typeof fetch>(async (url, options) => {
      expect(options?.redirect).toBe('error');
      const route = new URL(String(url));
      expect(route.hostname).toBe('127.0.0.1');
      if (route.pathname.startsWith('/object_info')) return Response.json(models);
      if (route.pathname === '/prompt') {
        const submitted = JSON.parse(String(options?.body)) as {
          prompt: ReturnType<typeof imageWorkflow>;
        };
        expect(submitted.prompt['2'].inputs.text).toBe(input.prompt);
        prefix = submitted.prompt['7'].inputs.filename_prefix;
        return Response.json({ prompt_id: promptId });
      }
      if (route.pathname === `/history/${promptId}`)
        return Response.json(
          ++polls === 1
            ? {}
            : {
                [promptId]: {
                  status: { completed: true, status_str: 'success' },
                  outputs: {
                    '7': {
                      images: [{ filename: `${prefix}_00001_.png`, subfolder: '', type: 'output' }]
                    }
                  }
                }
              }
        );
      expect(route.pathname).toBe('/view');
      expect(route.searchParams.get('filename')).toContain(prefix);
      return new Response(png());
    });
    const provider = new ComfyUiImageProvider({
      baseUrl: 'http://localhost:8188',
      fetchFn,
      pollMs: 1
    });
    expect((await provider.checkStatus()).checkpoints).toEqual(['local.safetensors']);
    expect(await provider.generate(input, new AbortController().signal)).toEqual(png());
    expect(polls).toBe(2);
  });
  it('cancels only its own queue item on abort and never invokes global interrupt', async () => {
    const controller = new AbortController();
    const paths: string[] = [];
    const fetchFn: typeof fetch = async (url, options) => {
      const route = new URL(String(url)).pathname;
      paths.push(route);
      if (route.startsWith('/object_info')) return Response.json(models);
      if (route === '/prompt') return Response.json({ prompt_id: promptId });
      if (route.startsWith('/history')) {
        controller.abort();
        return Response.json({});
      }
      if (route === '/queue')
        expect(JSON.parse(String(options?.body))).toEqual({ delete: [promptId] });
      return new Response(null, { status: route.startsWith('/api/jobs') ? 404 : 200 });
    };
    await expect(
      new ComfyUiImageProvider({ fetchFn, pollMs: 1 }).generate(input, controller.signal)
    ).rejects.toThrow();
    expect(paths).toContain(`/api/jobs/${promptId}/cancel`);
    expect(paths).toContain('/queue');
    expect(paths).not.toContain('/interrupt');
  });
  it.each(['path', 'foreign', 'mime', 'size', 'engine'])(
    'rejects %s output without exposing engine errors',
    async (issue) => {
      let prefix = '';
      let viewed = false;
      const provider = new ComfyUiImageProvider({
        pollMs: 1,
        fetchFn: async (url, options) => {
          const route = new URL(String(url)).pathname;
          if (route.startsWith('/object_info')) return Response.json(models);
          if (route === '/prompt') {
            prefix = (
              JSON.parse(String(options?.body)) as { prompt: ReturnType<typeof imageWorkflow> }
            ).prompt['7'].inputs.filename_prefix;
            return Response.json({ prompt_id: promptId });
          }
          if (route.startsWith('/history'))
            return Response.json({
              [promptId]: {
                status: { completed: true, status_str: issue === 'engine' ? 'error' : 'success' },
                outputs: {
                  '7': {
                    images: [
                      {
                        filename: issue === 'foreign' ? 'other-job.png' : `${prefix}_00001_.png`,
                        subfolder: issue === 'path' ? '../private' : '',
                        type: 'output'
                      }
                    ]
                  }
                }
              }
            });
          if (route === '/view') {
            viewed = true;
            return issue === 'size'
              ? new Response(png(), { headers: { 'Content-Length': String(17 * 1024 * 1024) } })
              : new Response('<script>secret</script>');
          }
          return new Response(null, { status: 200 });
        }
      });
      await expect(provider.generate(input, new AbortController().signal)).rejects.toThrow(
        /ComfyUI/
      );
      expect(viewed).toBe(issue === 'mime' || issue === 'size');
    }
  );
  it('reports an unavailable engine honestly and never downloads models', async () => {
    const fetchFn = vi.fn<typeof fetch>(async () => {
      throw new Error('private upstream failure');
    });
    const provider = new ComfyUiImageProvider({ fetchFn });
    expect(await provider.checkStatus()).toMatchObject({ available: false, checkpoints: [] });
    await expect(provider.generate(input, new AbortController().signal)).rejects.toThrow(
      'Cannot reach'
    );
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(
      fetchFn.mock.calls.every(([url]) =>
        String(url).endsWith('/object_info/CheckpointLoaderSimple')
      )
    ).toBe(true);
  });
});
