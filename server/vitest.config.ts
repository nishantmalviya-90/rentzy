import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], env: { NODE_ENV: 'test', DATABASE_URL: '', LOCAL: '1' }, hookTimeout: 60_000, testTimeout: 20_000 },
});
