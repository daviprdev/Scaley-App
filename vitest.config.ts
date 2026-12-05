import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/calc/**/*.ts'],
      exclude: ['src/lib/calc/**/*.test.ts', 'src/lib/calc/index.ts'],
      reporter: ['text', 'text-summary'],
      thresholds: { functions: 100 },
    },
  },
});
