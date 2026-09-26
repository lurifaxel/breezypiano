import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import test from 'node:test';

void test('GLOBAL-FONTS-001: app font faces use app-owned static assets', async () => {
  const css = await readFile(
    new URL('../app/globals.css', import.meta.url),
    'utf8',
  );
  const layout = await readFile(
    new URL('../app/layout.tsx', import.meta.url),
    'utf8',
  );

  assert.match(css, /url\(['"]?\/fonts\/geist-latin\.woff2/);
  assert.match(css, /url\(['"]?\/fonts\/geist-mono-latin\.woff2/);
  assert.doesNotMatch(layout, /next\/font\/google/);
  assert.ok(
    (await stat(new URL('../public/fonts/geist-latin.woff2', import.meta.url)))
      .size > 0,
  );
  assert.ok(
    (
      await stat(
        new URL('../public/fonts/geist-mono-latin.woff2', import.meta.url),
      )
    ).size > 0,
  );
});
