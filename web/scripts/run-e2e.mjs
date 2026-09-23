import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { mkdir, mkdtemp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { startHarnessServer } from './browser-harness.mjs';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
export const SMOKE_SCENARIOS = ['landing', 'views', 'account'];
export const defaultConcurrency = (smoke, configured = process.env.BREEZYPIANO_E2E_CONCURRENCY) => Number(configured ?? (smoke ? 1 : 4));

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

export function selectScenarioCommands(commands, requestedScenarios) {
  if (!requestedScenarios.length) return commands;
  const available = new Map(commands.map((command) => [command.slice('test:e2e:'.length), command]));
  const selected = [];
  for (const scenario of requestedScenarios.flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean)) {
    const command = available.get(scenario);
    if (!command) throw new Error(`Unknown E2E scenario: ${scenario}. Available scenarios: ${[...available.keys()].join(', ')}`);
    if (!selected.includes(command)) selected.push(command);
  }
  return commands.filter((command) => selected.includes(command));
}

function requestedScenarios(args) {
  const requested = [];
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--scenario') {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new Error('--scenario requires a scenario name');
      requested.push(value);
    } else if (argument.startsWith('--scenario=')) {
      requested.push(argument.slice('--scenario='.length));
    } else {
      throw new Error(`Unknown E2E runner argument: ${argument}`);
    }
  }
  return requested;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  const args = process.argv.slice(2);
  const smoke = args.includes('--smoke');
  const scenarioArgs = args.filter((argument) => argument !== '--smoke');
  if (smoke && scenarioArgs.length) throw new Error('--smoke cannot be combined with --scenario');
  const allCommands = Object.keys(scripts).filter((name) => name.startsWith('test:e2e:') && !['test:e2e:smoke', 'test:e2e:song-dnd', 'test:e2e:ai-live', 'test:e2e:ai-song-source'].includes(name));
  const commands = selectScenarioCommands(allCommands, smoke ? SMOKE_SCENARIOS : requestedScenarios(scenarioArgs));
  if (!commands.length) throw new Error('No browser scenarios registered');
  const concurrency = defaultConcurrency(smoke);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('BREEZYPIANO_E2E_CONCURRENCY must be a positive integer');
  const root = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
  await mkdir(root, { recursive: true });
  const stateDirectory = process.env.BREEZYPIANO_STATE_DIR || await mkdtemp(resolve(root, 'e2e-state-'));
  const server = await startHarnessServer(resolve(await mkdtemp(resolve(root, 'e2e-server-')), 'server.log'), { stateDirectory });
  try {
    const childEnv = { ...process.env, BREEZYPIANO_STATE_DIR: stateDirectory, BREEZYPIANO_SHARED_SERVER_URL: server.baseUrl, BREEZYPIANO_HARNESS_ID: server.runId };
    const outcomes = await runWithConcurrency(commands, concurrency, (command) => new Promise((accept, reject) => {
      const startedAt = performance.now();
      const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {
        cwd: webRoot, env: childEnv, stdio: 'inherit',
      });
      child.once('error', reject);
      child.once('close', (exitCode) => accept({ command, exitCode, durationMs: Math.round(performance.now() - startedAt) }));
    }));
    const failures = outcomes.filter(({ exitCode }) => exitCode !== 0).map(({ command }) => command);
    console.log('E2E scenario timings:\n' + outcomes.map(({ command, durationMs }) => `  ${command}: ${durationMs}ms`).join('\n'));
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
