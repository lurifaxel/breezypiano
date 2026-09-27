import { spawn, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import http from 'node:http';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  readlink,
  rm,
  writeFile,
} from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCached } from './verification-cache.mjs';
import { withDirectoryLock } from './verification-lock.mjs';
import { parseDockerStats, recordDockerStats } from './verification-metrics.mjs';
import { createSupabaseProjectId, createWorktreePorts, supabaseContext } from '../../scripts/supabase-local.mjs';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = resolve(webRoot, '..');
const artifactRoot = resolve(webRoot, 'artifacts');
await mkdir(artifactRoot, { recursive: true });
const runDir = await mkdtemp(resolve(artifactRoot, 'verify-'));
const isCi = process.env.CI === 'true';
const fixtureId = randomUUID();
if (isCi) process.env.BREEZYPIANO_SUPABASE_RUN_ID = runDir;
else delete process.env.BREEZYPIANO_SUPABASE_RUN_ID;
const localEnvPath = resolve(webRoot, '.env.local');
const previousLocalEnv = isCi
  ? await readFile(localEnvPath, 'utf8').catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error))
  : null;
const git = (args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
const hash = (content) => createHash('sha256').update(content).digest('hex');
async function fingerprint() {
  const paths = [
    ...new Set(
      git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'])
        .split('\0')
        .filter(Boolean),
    ),
  ].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const digest = createHash('sha256');
  for (const path of paths) {
    digest.update(path + '\0');
    const absolutePath = resolve(repoRoot, path);
    try {
      const stats = await lstat(absolutePath);
      digest.update(
        stats.isSymbolicLink()
          ? `<symlink>${await readlink(absolutePath)}`
          : await readFile(absolutePath),
      );
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      digest.update('<deleted>');
    }
    digest.update('\0');
  }
  return digest.digest('hex');
}
async function artifacts(directory) {
  const results = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) results.push(...(await artifacts(path)));
    else if (entry.isFile())
      results.push({
        path: relative(runDir, path),
        sha256: hash(await readFile(path)),
      });
  }
  return results;
}
const report = {
  startedAt: new Date().toISOString(),
  source: {
    commit: git(['rev-parse', 'HEAD']).trim(),
    fingerprint: await fingerprint(),
  },
  stages: [],
  assertionsPassed: false,
  supabase: {
    required: true, configured: false, projectId: createSupabaseProjectId(repoRoot),
    ports: createWorktreePorts(repoRoot), migrationReset: false, migrationUp: false,
    migrationRevision: null, fixtureId, testMode: isCi ? 'ephemeral-ci' : 'persistent-worktree',
    resources: { sampleCount: 0, containerNames: [], peakContainerCount: 0, peakMemoryMiB: 0, peakCpuPercent: 0 },
  },
  artifactsCaptured: false,
};
const cacheRoot = resolve(repoRoot, '.cache/breezypiano-verification');
const cacheableStages = new Set(['test:harness', 'test:view-specs', 'test:unit', 'lint', 'build']);
const supabaseCommands = ['supabase:start', isCi ? 'supabase:reset' : 'supabase:migrate', 'supabase:check', 'test:integration:supabase'];
const commands = ['test:harness', 'test:view-specs', 'test:unit', 'lint', 'build'];
let interruptedBy;
let resourceTimer;
let resourceSampleInFlight;
let dockerSocketPath;
const activeChildren = new Set();
function noteInterruption() {
  if (!interruptedBy) return;
  const message = 'Verification interrupted by ' + interruptedBy;
  if (!report.error?.includes(message)) report.error = [report.error, message].filter(Boolean).join('; ');
  report.assertionsPassed = false;
  process.exitCode = interruptedBy === 'SIGINT' ? 130 : 143;
}
function handleSignal(signal) {
  if (interruptedBy) return;
  interruptedBy = signal;
  noteInterruption();
  for (const { child, command } of activeChildren) {
    if (command === 'supabase:stop') continue;
    try {
      if (process.platform === 'win32') child.kill(signal);
      else process.kill(-child.pid, signal);
    } catch {
      child.kill(signal);
    }
  }
}
process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));
function dockerGet(path) {
  return new Promise((accept, reject) => {
    const request = http.get({ socketPath: dockerSocketPath, path: '/v1.43' + path, timeout: 5000 }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { body += chunk; });
      response.once('end', () => {
        if (response.statusCode !== 200) reject(new Error(`Docker API returned ${response.statusCode}: ${body.slice(0, 200)}`));
        else {
          try { accept(JSON.parse(body)); }
          catch (error) { reject(error); }
        }
      });
    });
    request.once('timeout', () => request.destroy(new Error('Docker API request timed out')));
    request.once('error', reject);
  });
}
async function sampleSupabaseResources() {
  if (resourceSampleInFlight) return resourceSampleInFlight;
  resourceSampleInFlight = (async () => {
    if (!dockerSocketPath) {
      const host = execFileSync('docker', ['context', 'inspect', '--format', '{{(index .Endpoints "docker").Host}}'], { encoding: 'utf8', timeout: 5000 }).trim();
      if (!host.startsWith('unix://')) throw new Error(`Unsupported Docker socket: ${host}`);
      dockerSocketPath = host.slice('unix://'.length);
    }
    const containers = await dockerGet('/containers/json?all=false');
    const stack = containers.filter(({ Names }) => Names.some((name) => name.endsWith(report.supabase.projectId)));
    const samples = await Promise.all(stack.map(async ({ Id, Names }) => {
      const stats = await dockerGet(`/containers/${Id}/stats?stream=false`);
      return parseDockerStats(Names[0].slice(1), stats);
    }));
    recordDockerStats(report.supabase.resources, samples);
    delete report.supabase.resources.sampleError;
  })().catch((error) => {
    report.supabase.resources.sampleError = error.message;
  }).finally(() => { resourceSampleInFlight = undefined; });
  return resourceSampleInFlight;
}
function startSupabaseResourceSampling() {
  void sampleSupabaseResources();
  resourceTimer = setInterval(() => { void sampleSupabaseResources(); }, 1500);
  resourceTimer.unref();
}
async function stopSupabaseResourceSampling() {
  if (!resourceTimer) return;
  clearInterval(resourceTimer);
  resourceTimer = undefined;
  if (resourceSampleInFlight) await resourceSampleInFlight;
  await sampleSupabaseResources();
}
async function runStage(command) {
  if (interruptedBy && command !== 'supabase:stop')
    throw new Error('Verification interrupted by ' + interruptedBy);
  const logPath = resolve(runDir, command.replaceAll(':', '-') + '.log');
  const stage = {
    command: 'npm run ' + command,
    logPath: relative(repoRoot, logPath),
    startedAt: new Date().toISOString(),
  };
  report.stages.push(stage);
  const log = createWriteStream(logPath);
  const stateDirectory = resolve(
    runDir,
    command.replaceAll(':', '-') + '-state',
  );
  const run = () =>
    new Promise((accept, reject) => {
      if (interruptedBy && command !== 'supabase:stop') {
        accept(interruptedBy === 'SIGINT' ? 130 : 143);
        return;
      }
      const child = spawn(
        process.platform === 'win32' ? 'npm.cmd' : 'npm',
        ['run', command],
        {
          cwd: webRoot,
          env: {
            ...process.env,
            NEXT_PUBLIC_SUPABASE_URL: undefined,
            NEXT_PUBLIC_SUPABASE_ANON_KEY: undefined,
            SUPABASE_SERVICE_ROLE_KEY: undefined,
            SUPABASE_ACCESS_TOKEN: undefined,
            SUPABASE_DB_PASSWORD: undefined,
            BREEZYPIANO_RUN_DIR: runDir,
            BREEZYPIANO_STATE_DIR: stateDirectory,
            BREEZYPIANO_TEST_FIXTURE_ID: fixtureId,
          },
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: process.platform !== 'win32',
        },
      );
      activeChildren.add({ child, command });
      child.stdout.on('data', (chunk) => {
        process.stdout.write(chunk);
        log.write(chunk);
      });
      child.stderr.on('data', (chunk) => {
        process.stderr.write(chunk);
        log.write(chunk);
      });
      child.once('error', (error) => {
        for (const active of activeChildren) if (active.child === child) activeChildren.delete(active);
        reject(error);
      });
      child.once('close', (code, signal) => {
        for (const active of activeChildren) if (active.child === child) activeChildren.delete(active);
        accept(code ?? (signal === 'SIGINT' ? 130 : signal === 'SIGTERM' ? 143 : 1));
      });
    });
  const execute = () =>
    command === 'build'
      ? withDirectoryLock(resolve(artifactRoot, 'build.lock'), run)
      : run();
  const result = await (
    cacheableStages.has(command)
      ? runCached(
          resolve(
            cacheRoot,
            report.source.fingerprint +
              '-' +
              command.replaceAll(':', '-') +
              '.json',
          ),
          execute,
        )
      : Promise.resolve(execute()).then((exitCode) => ({
          cached: false,
          exitCode,
        }))
  ).finally(() => new Promise((accept) => log.end(accept)));
  const { cached, exitCode } = result;
  if (cached)
    log.write(
      'Cached successful stage for source fingerprint ' +
        report.source.fingerprint +
        '\n',
    );
  stage.cached = cached;
  stage.exitCode = exitCode;
  stage.finishedAt = new Date().toISOString();
  return stage;
}
try {
  const fastStages = await Promise.all(commands.map(runStage));
  const fastFailures = fastStages.filter(({ exitCode }) => exitCode !== 0);
  if (fastFailures.length) throw new Error(fastFailures.map((stage) => stage.command + ' failed (exit ' + stage.exitCode + ')').join('\n'));
  for (const command of [...supabaseCommands, 'test:integration']) {
    const stage = await runStage(command);
    if (stage.exitCode !== 0) throw new Error(stage.command + ' failed (exit ' + stage.exitCode + ')');
    if (command === 'supabase:start') startSupabaseResourceSampling();
  }
  const backendStages = report.stages.filter(({ command }) => supabaseCommands.includes(command.replace('npm run ', '')));
  report.supabase.migrationReset = backendStages.find(({ command }) => command === 'npm run supabase:reset')?.exitCode === 0;
  report.supabase.migrationUp = backendStages.find(({ command }) => command === 'npm run supabase:migrate')?.exitCode === 0;
  report.supabase.migrationRevision = (await readdir(resolve(repoRoot, 'supabase/migrations')))
    .filter((name) => name.endsWith('.sql')).sort().at(-1);
  report.supabase.configured = backendStages.every(({ exitCode }) => exitCode === 0);
  const context = await supabaseContext(repoRoot);
  report.supabase.projectId = context.projectId;
  report.supabase.ports = context.ports;
  report.source.finalFingerprint = await fingerprint();
  if (report.source.finalFingerprint !== report.source.fingerprint)
    throw new Error(
      'Source files changed during verification. Rerun on the final changes.',
    );
  report.assertionsPassed = true;
} catch (error) {
  report.error = error.message;
  process.exitCode = 1;
} finally {
  await stopSupabaseResourceSampling();
  try {
    if (isCi) {
      const cleanup = await runStage('supabase:stop');
      if (cleanup.exitCode !== 0 && !report.error) {
        report.error = 'npm run supabase:stop failed (exit ' + cleanup.exitCode + ')';
        process.exitCode = 1;
      }
      if (cleanup.exitCode !== 0) report.assertionsPassed = false;
    }
  } catch (error) {
    if (!report.error) {
      report.error = 'npm run supabase:stop failed: ' + error.message;
      process.exitCode = 1;
    }
    report.assertionsPassed = false;
  }
  noteInterruption();
  if (isCi) {
    if (previousLocalEnv === null) await rm(localEnvPath, { force: true });
    else await writeFile(localEnvPath, previousLocalEnv, { mode: 0o600 });
  }
  report.files = await artifacts(runDir);
  report.finishedAt = new Date().toISOString();
  report.elapsedSeconds = (Date.parse(report.finishedAt) - Date.parse(report.startedAt)) / 1000;
  noteInterruption();
  const reportPath = resolve(runDir, 'report.json');
  const interruptedBeforeReportWrite = interruptedBy;
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  noteInterruption();
  if (!interruptedBeforeReportWrite && interruptedBy)
    await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log('\nVerification report: ' + reportPath);
  console.log(
    report.assertionsPassed
      ? 'PASS: automated checks.'
      : 'FAIL: ' + report.error,
  );
  const failedStages = report.stages.filter(({ exitCode }) => exitCode !== 0);
  if (failedStages.length)
    console.error(
      'Stage output logs:\n' +
        failedStages.map(({ command, logPath }) => `- ${command}: ${logPath}`).join('\n'),
    );
}
