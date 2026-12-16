import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  resolve: {
    alias: {
      'cloudflare:workers': path.resolve(__dirname, './app/server/lib/__tests__/workerEnv.ts'),
      '@': path.resolve(__dirname, './app'),
    },
  },
  test: {
    globals: true,
    environment: 'node',
    include: ['app/**/__tests__/**/*.{test,spec}.{ts,tsx,js,jsx}'],
    pool: 'threads',
    watch: false,
  },
});
