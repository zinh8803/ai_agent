import type { AskResult } from '@zinh8803/shared';

export function headers(): HeadersInit {
  const token = sessionStorage.getItem('lka-token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}
export async function api<T>(
  url: string,
  method = 'GET',
  body?: unknown,
  signal?: AbortSignal
): Promise<T> {
  const response = await fetch(`/api${url}`, {
    redirect: 'error',
    method,
    headers: {
      ...headers(),
      ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' })
    },
    body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    signal
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(error?.error?.message ?? `HTTP ${response.status}`);
  }
  return response.json() as Promise<T>;
}
export async function events(
  url: string,
  body: unknown,
  signal: AbortSignal,
  receive: (event: string, data: unknown) => void
): Promise<void> {
  const response = await fetch(`/api${url}`, {
    redirect: 'error',
    method: 'POST',
    headers: { ...headers(), ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) },
    body: body instanceof FormData ? body : JSON.stringify(body),
    signal
  });
  if (!response.ok) {
    const error = (await response.json()) as { error?: { message?: string } };
    throw new Error(error.error?.message ?? `HTTP ${response.status}`);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Streaming unavailable');
  const decoder = new TextDecoder();
  let pending = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      pending += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let index: number;
      while ((index = pending.indexOf('\n\n')) >= 0) {
        const frame = pending.slice(0, index);
        pending = pending.slice(index + 2);
        const event =
          frame
            .split('\n')
            .find((line) => line.startsWith('event:'))
            ?.slice(6)
            .trim() ?? 'message';
        const data = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n');
        if (data) receive(event, JSON.parse(data));
      }
    }
  } finally {
    reader.releaseLock();
  }
}
export async function download(url: string, filename: string, method = 'GET'): Promise<void> {
  const response = await fetch(`/api${url}`, {
    redirect: 'error',
    method,
    headers: { ...headers(), 'Content-Type': 'application/json' },
    body: method === 'POST' ? '{}' : undefined
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(await response.blob());
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Retain received text on timeout, cancellation and truncated connections. */
export class InterruptedAnswerError extends Error {
  constructor(message: string, readonly partialAnswer: string) {
    super(message);
    this.name = 'InterruptedAnswerError';
  }
}
export async function answerStream(
  url: string,
  body: unknown,
  signal: AbortSignal,
  onDraft: (draft: string) => void
): Promise<AskResult> {
  let draft = '';
  let result: AskResult | undefined;
  try {
    await events(url, body, signal, (event, data) => {
      if (event === 'token') {
        draft += (data as { token: string }).token;
        onDraft(draft);
      }
      if (event === 'error') throw new Error((data as { message: string }).message);
      if (event === 'result') result = data as AskResult;
    });
    if (!result) throw new Error('Connection ended before the answer completed.');
    return result;
  } catch (error) {
    throw new InterruptedAnswerError(error instanceof Error ? error.message : String(error), draft);
  }
}

export async function importDocument(url: string, file: File, receive: (progress: import('@zinh8803/shared').ImportProgress) => void): Promise<void> {
  const data = new FormData(); data.set('file', file);
  let completed = false;
  await events(url, data, new AbortController().signal, (event, value) => {
    if (event === 'error') throw new Error((value as { message: string }).message);
    if (event === 'progress') receive(value as import('@zinh8803/shared').ImportProgress);
    if (event === 'result') completed = true;
  });
  if (!completed) throw new Error('Import connection interrupted. Check document status before retrying.');
}
