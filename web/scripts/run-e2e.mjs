import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const commands = Object.keys(scripts).filter((name) => name.startsWith('test:e2e:'));
if (!commands.length) throw new Error('No browser scenarios registered');
const failures = [];
for (const command of commands) {
  const exitCode = await new Promise((accept, reject) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {
      cwd: webRoot, env: process.env, stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('close', accept);
  });
  if (exitCode !== 0) failures.push(command);
}
if (failures.length) {
  console.error('FAILED browser scenarios: ' + failures.join(', '));
  process.exitCode = 1;
} else {
  console.log('PASS: all ' + commands.length + ' browser scenarios');
}
