import { access, readdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const webRoot = resolve(scriptRoot, '..');
const viewsRoot = resolve(webRoot, 'app/views');

const expectedViews = ['studio', 'pinned', 'songs', 'songs-create', 'settings'];
const missing = [];

for (const view of expectedViews) {
  const specPath = resolve(viewsRoot, view, 'VIEW.md');
  try {
    await access(specPath);
  } catch {
    missing.push(`app/views/${view}/VIEW.md`);
  }
}

const orphaned = [];
for (const entry of await readdir(viewsRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  if (!expectedViews.includes(entry.name)) {
    orphaned.push(`app/views/${entry.name}/VIEW.md`);
  }
}

if (missing.length || orphaned.length) {
  if (missing.length) console.error(`Missing view specs:\n- ${missing.join('\n- ')}`);
  if (orphaned.length) console.error(`Unregistered view specs:\n- ${orphaned.join('\n- ')}`);
  process.exit(1);
}

console.log(`PASS: ${expectedViews.length} registered view specs exist`);
