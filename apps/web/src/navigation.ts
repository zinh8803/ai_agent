export const PAGE_PATHS = { dashboard: '/', chat: '/chat', images: '/images', knowledge: '/knowledge', agents: '/agents', runs: '/runs', settings: '/settings', about: '/about' } as const;
export type Page = keyof typeof PAGE_PATHS;
export function pageFromPath(path: string): Page {
  const normalized = path.replace(/\/+$/u, '') || '/';
  return (Object.keys(PAGE_PATHS) as Page[]).find(page => PAGE_PATHS[page] === normalized) ?? 'dashboard';
}
