import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const viewsRoot = resolve(webRoot, 'app/views');
const expectedViews = ['chord-explorer', 'pinned', 'songs', 'songs-create', 'settings'];
const { scripts } = JSON.parse(await readFile(resolve(webRoot, 'package.json'), 'utf8'));
const errors = [];
const checkCommands = (source, label) => {
  for (const match of source.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts[match[1]]) errors.push(label + ': undefined command ' + match[1]);
  }
};
for (const view of expectedViews) {
  const path = resolve(viewsRoot, view, 'SPEC.md');
  try {
    const spec = await readFile(path, 'utf8');
    if (!/^- .+/m.test(spec)) errors.push(view + ': no acceptance criteria');
    if (!/^## Verification/m.test(spec)) errors.push(view + ': no verification guidance');
    checkCommands(spec, view);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    errors.push(view + ': missing SPEC.md');
  }
}
for (const entry of await readdir(viewsRoot, { withFileTypes: true })) {
  if (entry.isDirectory() && !expectedViews.includes(entry.name)) errors.push('Unregistered view: ' + entry.name);
}
for (const path of ['../AGENTS.md', '../README.md', 'README.md', 'app/SPEC.md']) {
  checkCommands(await readFile(resolve(webRoot, path), 'utf8'), path);
}
for (const filename of await readdir(resolve(webRoot, 'scripts'))) {
  if (!/^test-(?:e2e-|song-).*\.mjs$/.test(filename)) continue;
  const command = Object.keys(scripts).find((key) => scripts[key] === 'node scripts/' + filename);
  if (!command?.startsWith('test:e2e:') || scripts['test:e2e'] !== 'node scripts/run-e2e.mjs')
    errors.push('Browser test missing from aggregate test:e2e: ' + filename);
}
if (errors.length) throw new Error(errors.join('\n'));
console.log('PASS: populated view specs, documented commands, and browser test registration');
