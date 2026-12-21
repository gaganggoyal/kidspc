import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    // Component workflows opt into jsdom per file.
    include: ['packages/**/*.test.ts', 'services/**/*.test.ts', 'apps/**/*.test.{ts,tsx,mjs}'],
    hookTimeout: 30_000,
    testTimeout: 30_000,
  },
  resolve: {
    alias: {
      '@kidpc/shared': r('./packages/shared/src/index.ts'),
      '@kidpc/policy': r('./packages/policy/src/index.ts'),
      '@kidpc/broker': r('./packages/broker/src/index.ts'),
    },
  },
});
