import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': resolve(import.meta.dirname) } },
  test: {
    environment: 'jsdom',
    include: ['tests/ai-grouped-song.component.test.tsx', 'tests/song-guide.component.test.tsx', 'tests/components.test.tsx', 'tests/account-settings.test.tsx', 'tests/song-chord-overview.component.test.tsx', 'tests/account-auth-dialog.component.test.tsx', 'tests/sidebar-account-menu.component.test.tsx', 'tests/landing-auth-entry.component.test.tsx'],
    environmentOptions: { jsdom: { pretendToBeVisual: true } },
  },
});
