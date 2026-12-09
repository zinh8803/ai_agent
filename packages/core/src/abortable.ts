import { ExecutionCancelledError } from '@zinh8803/shared';

/** Bounds waiting even when a custom adapter ignores its AbortSignal. */
export function abortable<T>(operation: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const onAbort = (): void => reject(new ExecutionCancelledError());
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
    operation.then(resolve, reject).finally(() => signal.removeEventListener('abort', onAbort));
  });
}

/** Bound each stream read; an uncooperative adapter cannot retain a run slot. */
export async function* abortableStream<T>(source: AsyncIterable<T>, signal: AbortSignal): AsyncGenerator<T> {
  const iterator = source[Symbol.asyncIterator]();
  try {
    while (true) {
      if (signal.aborted) throw new ExecutionCancelledError();
      const next = await abortable(iterator.next(), signal);
      if (signal.aborted) throw new ExecutionCancelledError();
      if (next.done) return;
      yield next.value;
    }
  } finally {
    if (iterator.return) {
      // Request cleanup, but do not wait forever for a generator blocked in next().
      await abortable(Promise.resolve().then(() => iterator.return!()), signal).catch(() => {});
    }
  }
}
