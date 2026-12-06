import { afterEach, expect, it, vi } from 'vitest';
import { importDocument } from './api';

afterEach(() => vi.unstubAllGlobals());
it('sends multipart data and requires a result after progress reaches 100', async () => {
  vi.stubGlobal('sessionStorage', { getItem: () => null });
  const fetchMock = vi.fn(async () => new Response('event: progress\ndata: {"stage":"complete","percent":100}\n\n'));
  vi.stubGlobal('fetch', fetchMock);
  const receive = vi.fn();
  await expect(importDocument('/import', new File(['text'], 'a.txt'), receive)).rejects.toThrow('interrupted');
  expect(receive).toHaveBeenCalledWith({ stage: 'complete', percent: 100 });
  const options = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
  expect(options[1].body).toBeInstanceOf(FormData);
  expect(options[1].headers).not.toHaveProperty('Content-Type');
  fetchMock.mockImplementation(async () => new Response('event: result\ndata: {"documentId":"doc"}\n\n'));
  await expect(importDocument('/import', new File(['text'], 'a.txt'), receive)).resolves.toBeUndefined();
});
it('surfaces import errors instead of treating a closed stream as success', async () => {
  vi.stubGlobal('sessionStorage', { getItem: () => null });
  vi.stubGlobal('fetch', vi.fn(async () => new Response('event: error\ndata: {"message":"Duplicate file"}\n\n')));
  await expect(importDocument('/import', new File(['text'], 'a.txt'), () => {})).rejects.toThrow('Duplicate file');
});
