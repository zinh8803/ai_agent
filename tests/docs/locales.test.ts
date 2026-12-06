import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';
import config from '../../apps/docs/.vitepress/config.js';

it('keeps Vietnamese navigation, footer sequence and page links in the Vietnamese locale', () => {
  const root = path.resolve('apps/docs');
  const vi = config.locales!.vi!;
  expect(vi.lang).toBe('vi');
  for (const item of [...vi.themeConfig!.nav!, ...vi.themeConfig!.sidebar![0]!.items!]) {
    expect(item.link).toMatch(/^\/vi\//u);
    expect(existsSync(path.join(root, `${item.link}.md`))).toBe(true);
  }
  for (const file of readdirSync(path.join(root, 'vi')).filter(name => name.endsWith('.md'))) {
    expect(existsSync(path.join(root, file))).toBe(true);
    const body = readFileSync(path.join(root, 'vi', file), 'utf8');
    for (const match of body.matchAll(/\]\(([^)]+)\)/gu)) {
      const link = match[1]!;
      if (/^(?:https?:|#)/u.test(link)) continue;
      const resolved = path.resolve(root, 'vi', link.split('#')[0]!);
      expect(resolved.startsWith(path.join(root, 'vi') + path.sep)).toBe(true);
      expect(existsSync(`${resolved}.md`)).toBe(true);
    }
  }
});
