import { expect, it, vi } from 'vitest';
import { ConsoleLogger } from './logger.js';

it('redacts nested and case-varied sensitive keys without mutating metadata or failing on cycles', () => {
  const output = vi.spyOn(console, 'log').mockImplementation(() => {});
  try {
    const meta: Record<string, unknown> = { headers: { Authorization: 'private-bearer' }, nested: [{ prompt: 'private-document' }], total: 10n };
    meta.self = meta;
    expect(() => new ConsoleLogger().info('Request', meta)).not.toThrow();
    const logged = String(output.mock.calls[0]?.[0]);
    expect(logged).not.toContain('private-bearer');
    expect(logged).not.toContain('private-document');
    expect(logged).toContain('[REDACTED]');
    expect(logged).toContain('[Circular]');
    expect(meta.headers).toEqual({ Authorization: 'private-bearer' });
  } finally { output.mockRestore(); }
});
