import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const unusedUiModules = [
  'accordion', 'alert-dialog', 'aspect-ratio', 'attachment', 'avatar',
  'breadcrumb', 'bubble', 'button-group', 'calendar', 'carousel', 'chart',
  'checkbox', 'collapsible', 'combobox', 'command', 'context-menu',
  'direction', 'drawer', 'empty', 'field', 'hover-card', 'input-otp', 'item',
  'kbd', 'marker', 'menubar', 'message-scroller', 'message', 'native-select',
  'navigation-menu', 'pagination', 'popover', 'progress', 'radio-group',
  'resizable', 'scroll-area', 'select', 'sidebar', 'slider', 'spinner',
  'table', 'tabs', 'toast',
];

void test('APP-MAINT-001: unused application surface is removed', async () => {
  const packageJson = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as {
    dependencies: Record<string, string>;
  };
  const removedDependencies = [
    '@shadcn/react', 'cmdk', 'date-fns', 'embla-carousel-react', 'input-otp',
    'react-day-picker', 'react-resizable-panels', 'recharts',
  ];

  for (const name of unusedUiModules) {
    await assert.rejects(
      readFile(new URL(`../components/ui/${name}.tsx`, import.meta.url)),
      new RegExp(`ENOENT.*${name}\\.tsx`),
    );
  }
  await assert.rejects(
    readFile(new URL('../lib/use-voice-transcription.ts', import.meta.url)),
    /ENOENT.*use-voice-transcription\.ts/,
  );
  await assert.rejects(
    readFile(new URL('../hooks/use-mobile.ts', import.meta.url)),
    /ENOENT.*use-mobile\.ts/,
  );
  await assert.rejects(
    readFile(new URL('../app/api/ai/transcription/route.ts', import.meta.url)),
    /ENOENT.*route\.ts/,
  );
  for (const dependency of removedDependencies) {
    assert.equal(packageJson.dependencies[dependency], undefined, `APP-MAINT-001: ${dependency} remains declared`);
  }
});
