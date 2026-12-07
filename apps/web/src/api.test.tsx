import { afterEach, expect, it, vi } from 'vitest';
import { api, events, download, answerStream, InterruptedAnswerError } from './api';

const encode = (event: string, data: unknown) =>
  new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
function mockStream(tail: (controller: ReadableStreamDefaultController<Uint8Array>) => void) {
  vi.stubGlobal('sessionStorage', { getItem: () => null });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encode('token', { token: 'Tóm tắt ' }));
      controller.enqueue(encode('token', { token: 'phần một.' }));
      tail(controller);
    }
  }))));
}
afterEach(() => vi.unstubAllGlobals());
it('refuses redirects for JSON, uploads, streams and authenticated downloads', async () => {
  vi.stubGlobal('sessionStorage', { getItem: () => 'private-token' });
  const fetchMock = vi.fn<typeof fetch>(async () => { throw new TypeError('redirect blocked'); });
  vi.stubGlobal('fetch', fetchMock);
  await expect(api('/agents/test/ask', 'POST', { question: 'private question' })).rejects.toThrow();
  const form = new FormData(); form.set('file', new Blob(['private document']), 'private.txt');
  await expect(events('/upload', form, new AbortController().signal, () => {})).rejects.toThrow();
  await expect(download('/system/backup', 'backup.sqlite', 'POST')).rejects.toThrow();
  for (const call of fetchMock.mock.calls) {
    expect(call[0]).toMatch(/^\/api\//);
    expect(call[1]?.redirect).toBe('error');
  }
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
it('keeps received summary text when the server times out', async () => {
  mockStream((controller) => {
    controller.enqueue(encode('error', { message: 'Execution exceeded timeout limit of 120000ms.' }));
    controller.close();
  });
  const drafts: string[] = [];
  await expect(answerStream('/test', {}, new AbortController().signal, (text) => drafts.push(text)))
    .rejects.toMatchObject({ partialAnswer: 'Tóm tắt phần một.', message: expect.stringContaining('120000ms') });
  expect(drafts).toEqual(['Tóm tắt ', 'Tóm tắt phần một.']);
});
it('treats EOF without a result as interruption instead of silently discarding tokens', async () => {
  mockStream((controller) => controller.close());
  await expect(answerStream('/test', {}, new AbortController().signal, () => {}))
    .rejects.toMatchObject({ partialAnswer: 'Tóm tắt phần một.', name: 'InterruptedAnswerError' });
});
it('retains partial text when Stop aborts an active reader', async () => {
  const abort = new AbortController();
  mockStream((controller) => abort.signal.addEventListener('abort', () =>
    controller.error(new DOMException('Stopped', 'AbortError'))));
  const work = answerStream('/test', {}, abort.signal, (draft) => {
    if (draft.endsWith('một.')) abort.abort();
  });
  await expect(work).rejects.toMatchObject({ partialAnswer: 'Tóm tắt phần một.' });
});
it('returns the authoritative final answer on a successful stream', async () => {
  const result = { answer: 'Complete answer', conversationId: 'conversation', messageId: 'message', citations: [] };
  mockStream((controller) => {
    controller.enqueue(encode('result', result));
    controller.close();
  });
  await expect(answerStream('/test', {}, new AbortController().signal, () => {})).resolves.toEqual(result);
});
it('retains the draft on a network read failure', async () => {
  mockStream((controller) => { setTimeout(() => controller.error(new Error('Network lost')), 0); });
  const failure = await answerStream('/test', {}, new AbortController().signal, () => {}).catch((error: unknown) => error);
  expect(failure).toBeInstanceOf(InterruptedAnswerError);
  expect(failure).toMatchObject({ partialAnswer: 'Tóm tắt phần một.', message: 'Network lost' });
});
