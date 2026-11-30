import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    // whole-page tests click through several renders; React 19's development build made them about twice as slow
    testTimeout: 15_000,
    // Node 25 ships its own global localStorage (without a backing file it has no setItem) that shadows
    // jsdom's; turning Node's off lets the jsdom one through.
    poolOptions: { forks: { execArgv: ['--no-experimental-webstorage'] } },
    exclude: ['node_modules', 'e2e', '.next', 'dist', '.stryker-tmp'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
