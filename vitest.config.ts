import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@zinh8803/shared/response-effort': path.resolve(rootDir, 'packages/shared/src/response-effort.ts'),
      '@zinh8803/tools': path.resolve(rootDir, 'packages/tools/src/index.ts'),
      '@zinh8803/memory': path.resolve(rootDir, 'packages/memory/src/index.ts'),
      '@zinh8803/shared': path.resolve(rootDir, 'packages/shared/src/index.ts'),
      '@zinh8803/domain': path.resolve(rootDir, 'packages/domain/src/index.ts'),
      '@zinh8803/validation': path.resolve(rootDir, 'packages/validation/src/index.ts'),
      '@zinh8803/storage': path.resolve(rootDir, 'packages/storage/src/index.ts'),
      '@zinh8803/providers': path.resolve(rootDir, 'packages/providers/src/index.ts'),
      '@zinh8803/knowledge': path.resolve(rootDir, 'packages/knowledge/src/index.ts'),
      '@zinh8803/retrieval': path.resolve(rootDir, 'packages/retrieval/src/index.ts'),
      '@zinh8803/citations': path.resolve(rootDir, 'packages/citations/src/index.ts'),
      '@zinh8803/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@zinh8803/sdk': path.resolve(rootDir, 'packages/sdk/src/index.ts'),
      '@zinh8803/cli': path.resolve(rootDir, 'packages/cli/src/index.ts')
    }
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/server/src/**/*.test.ts', 'apps/web/src/**/*.test.tsx', 'packages/*/src/**/*.test.ts', 'packages/*/tests/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 15000
  }
});
