import { expect, it, vi } from 'vitest';
import { runCli } from './cli-app.js';

it.each(['2garbage', '2.5', '0', '-1', 'Infinity', '21'])('rejects --top-k %s before opening or modifying a runtime', async value => {
  const runtimeFactory = vi.fn();
  const stderr = vi.fn();
  const code = await runCli(['node', 'lka', 'ask', 'test', '--kb', 'test', '--top-k', value], { runtimeFactory, io: { stdout: vi.fn(), stderr } });
  expect(code).toBe(1);
  expect(stderr).toHaveBeenCalledWith(expect.stringContaining('top-k'));
  expect(runtimeFactory).not.toHaveBeenCalled();
});
