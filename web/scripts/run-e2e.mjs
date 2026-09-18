import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startHarnessServer } from './browser-harness.mjs';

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
  const commands = Object.keys(scripts).filter((name) => name.startsWith('test:e2e:') && !['test:e2e:song-dnd', 'test:e2e:ai-live', 'test:e2e:ai-song-source'].includes(name));
  if (!commands.length) throw new Error('No browser scenarios registered');
  const concurrency = Number(process.env.BREEZYPIANO_E2E_CONCURRENCY || 4);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('BREEZYPIANO_E2E_CONCURRENCY must be a positive integer');
  const root = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
  await mkdir(root, { recursive: true });
  const server = await startHarnessServer(resolve(await mkdtemp(resolve(root, 'e2e-server-')), 'server.log'));
  try {
    const childEnv = { ...process.env, BREEZYPIANO_SHARED_SERVER_URL: server.baseUrl, BREEZYPIANO_HARNESS_ID: server.runId };
    const outcomes = await runWithConcurrency(commands, concurrency, (command) => new Promise((accept, reject) => {
      const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {
        cwd: webRoot, env: childEnv, stdio: 'inherit',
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
  } finally {
    await server.stop();
  }
}
