import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },

  test: {
    environment: 'node',

    include: [
      'tests/unit/**/*.test.{ts,tsx}',
      'tests/integration/**/*.test.{ts,tsx}',
    ],

    clearMocks: true,
    restoreMocks: true,
    unstubEnvs: true,

    maxWorkers: 2,
    testTimeout: 10000,
    hookTimeout: 15000,

    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'json-summary', 'lcov'],
      reportsDirectory: './coverage',

      include: [
        'src/lib/**/*.{ts,tsx}',
        'src/app/api/**/*.ts',
      ],

      exclude: [
        '**/*.d.ts',
        '**/*.test.ts',
      ],
    },
  },
});
