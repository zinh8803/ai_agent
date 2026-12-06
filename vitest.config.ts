import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@lka/shared/response-effort': path.resolve(rootDir, 'packages/shared/src/response-effort.ts'),
      '@lka/tools': path.resolve(rootDir, 'packages/tools/src/index.ts'),
      '@lka/memory': path.resolve(rootDir, 'packages/memory/src/index.ts'),
      '@lka/shared': path.resolve(rootDir, 'packages/shared/src/index.ts'),
      '@lka/domain': path.resolve(rootDir, 'packages/domain/src/index.ts'),
      '@lka/validation': path.resolve(rootDir, 'packages/validation/src/index.ts'),
      '@lka/storage': path.resolve(rootDir, 'packages/storage/src/index.ts'),
      '@lka/providers': path.resolve(rootDir, 'packages/providers/src/index.ts'),
      '@lka/knowledge': path.resolve(rootDir, 'packages/knowledge/src/index.ts'),
      '@lka/retrieval': path.resolve(rootDir, 'packages/retrieval/src/index.ts'),
      '@lka/citations': path.resolve(rootDir, 'packages/citations/src/index.ts'),
      '@lka/core': path.resolve(rootDir, 'packages/core/src/index.ts'),
      '@lka/sdk': path.resolve(rootDir, 'packages/sdk/src/index.ts'),
      '@lka/cli': path.resolve(rootDir, 'packages/cli/src/index.ts')
    }
  },
  test: {
    globals: false,
    environment: 'node',
    include: ['apps/server/src/**/*.test.ts', 'apps/web/src/**/*.test.tsx', 'packages/*/src/**/*.test.ts', 'packages/*/tests/**/*.test.ts', 'tests/**/*.test.ts'],
    testTimeout: 15000
  }
});
