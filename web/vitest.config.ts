import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': resolve(import.meta.dirname) } },
  test: {
    environment: 'jsdom',
    include: ['tests/components.test.tsx', 'tests/account-settings.test.tsx'],
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
  },
});
