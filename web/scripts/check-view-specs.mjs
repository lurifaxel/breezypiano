import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const viewsRoot = resolve(webRoot, 'app/views');
const expectedViews = [
  'chord-explorer',
  'pinned',
  'songs',
  'songs-create',
  'settings',
];
const { scripts } = JSON.parse(
  await readFile(resolve(webRoot, 'package.json'), 'utf8'),
);
const verifySource = await readFile(resolve(webRoot, 'scripts/verify.mjs'), 'utf8');
const errors = [];
if (
  !scripts['test:components'] ||
  !scripts['test:logic'] ||
  !/test:components/.test(scripts['test:unit'] ?? '')
)
  errors.push(
    'TEST-ARCH-001: logic and component suites must be registered in test:unit',
  );
if (!scripts['test:integration'] || !/test:integration/.test(scripts.test ?? ''))
  errors.push('TEST-ARCH-003: real database integration must be registered in test');
if (!/['"]test:unit['"]/.test(verifySource) || !/['"]test:integration['"]/.test(verifySource))
  errors.push('TEST-ARCH-003: routine verification must run unit and database integration tests');
if (
  Object.keys(scripts).some(
    (name) => name === 'test:e2e' || name.startsWith('test:e2e:'),
  )
)
  errors.push(
    'TEST-ARCH-001: routine web suite must not register browser journeys',
  );
const checkCommands = (source, label) => {
  for (const match of source.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts[match[1]])
      errors.push(label + ': undefined command ' + match[1]);
  }
};
for (const view of expectedViews) {
  const path = resolve(viewsRoot, view, 'SPEC.md');
  try {
    const spec = await readFile(path, 'utf8');
    if (!/^- .+/m.test(spec)) errors.push(view + ': no acceptance criteria');
    if (!/^## Verification/m.test(spec))
      errors.push(view + ': no verification guidance');
    checkCommands(spec, view);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    errors.push(view + ': missing SPEC.md');
  }
}
for (const entry of await readdir(viewsRoot, { withFileTypes: true })) {
  if (entry.isDirectory() && !expectedViews.includes(entry.name))
    errors.push('Unregistered view: ' + entry.name);
}
for (const path of [
  '../AGENTS.md',
  '../README.md',
  'README.md',
  'app/SPEC.md',
]) {
  checkCommands(await readFile(resolve(webRoot, path), 'utf8'), path);
}
if (errors.length) throw new Error(errors.join('\n'));
console.log(
  'PASS: populated view specs, documented commands, and fast test registration',
);
