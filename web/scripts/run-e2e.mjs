import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
export async function runWithConcurrency(items, limit, task) {
  const results = Array(items.length);
  let next = 0;
  async function worker() {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await task(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const commands = Object.keys(scripts).filter((name) => name.startsWith('test:e2e:'));
  if (!commands.length) throw new Error('No browser scenarios registered');
  const concurrency = Number(process.env.PIANOPAL_E2E_CONCURRENCY || 2);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('PIANOPAL_E2E_CONCURRENCY must be a positive integer');
  const outcomes = await runWithConcurrency(commands, concurrency, (command) => new Promise((accept, reject) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {
      cwd: webRoot, env: process.env, stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('close', (exitCode) => accept({ command, exitCode }));
  }));
  const failures = outcomes.filter(({ exitCode }) => exitCode !== 0).map(({ command }) => command);
  if (failures.length) {
    console.error('FAILED browser scenarios: ' + failures.join(', '));
    process.exitCode = 1;
  } else {
    console.log('PASS: all ' + commands.length + ' browser scenarios');
  }
}
