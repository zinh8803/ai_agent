import { expect, it } from 'vitest';
import { PAGE_PATHS, pageFromPath } from './navigation';

it('resolves each directly opened page including trailing slashes', () => {
  for (const [page, path] of Object.entries(PAGE_PATHS)) {
    expect(pageFromPath(path)).toBe(page);
    expect(pageFromPath(`${path}/`)).toBe(page);
  }
  expect(pageFromPath('/unknown')).toBe('dashboard');
});
