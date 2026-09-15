import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { lstat, mkdir, mkdtemp, readFile, readdir, readlink, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCached } from './verification-cache.mjs';
import { withDirectoryLock } from './verification-lock.mjs';

const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = resolve(webRoot, '..');
const artifactRoot = resolve(webRoot, 'artifacts');
await mkdir(artifactRoot, { recursive: true });
const runDir = await mkdtemp(resolve(artifactRoot, 'verify-'));
const git = (args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' });
const hash = (content) => createHash('sha256').update(content).digest('hex');
async function fingerprint() {
  const paths = [...new Set(git(['ls-files', '-z', '--cached', '--others', '--exclude-standard']).split('\0').filter(Boolean))].sort((a, b) => a < b ? -1 : a > b ? 1 : 0);
  const digest = createHash('sha256');
  for (const path of paths) {
    digest.update(path + '\0');
    const absolutePath = resolve(repoRoot, path);
    try {
      const stats = await lstat(absolutePath);
      digest.update(stats.isSymbolicLink() ? `<symlink>${await readlink(absolutePath)}` : await readFile(absolutePath));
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
    if (entry.isDirectory()) results.push(...await artifacts(path));
    else if (entry.isFile()) results.push({
      path: relative(runDir, path), sha256: hash(await readFile(path)),
    });
  }
  return results;
}
const report = {
  startedAt: new Date().toISOString(),
  source: { commit: git(['rev-parse', 'HEAD']).trim(), fingerprint: await fingerprint() },
  stages: [], assertionsPassed: false, artifactsCaptured: false,
  visualInspection: 'pending; open the listed PNGs/GIFs and report observations separately',
};
const cacheRoot = resolve(repoRoot, '.cache/breezypiano-verification');
const cacheableStages = new Set(['test:harness', 'test:view-specs', 'test:unit', 'lint', 'build']);
const commands = ['test:harness', 'test:view-specs', 'test:unit', 'lint', 'build', 'test:e2e', 'screenshot'];
// Camera recognition is paused. Its independent integration command stays opt-in.
if (process.argv.includes('--camera')) commands.push('proof');
async function runStage(command) {
  const stage = { command: 'npm run ' + command, startedAt: new Date().toISOString() };
  report.stages.push(stage);
  const log = createWriteStream(resolve(runDir, command.replaceAll(':', '-') + '.log'));
  const stateDirectory = resolve(runDir, command.replaceAll(':', '-') + '-state');
  const run = () => new Promise((accept, reject) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', command], {
      cwd: webRoot, env: {
        ...process.env,
        BREEZYPIANO_RUN_DIR: runDir,
        BREEZYPIANO_STATE_DIR: stateDirectory,
        ...(command === 'screenshot' ? { BREEZYPIANO_CAPTURE_UI: '1' } : {}),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.stdout.on('data', (chunk) => { process.stdout.write(chunk); log.write(chunk); });
    child.stderr.on('data', (chunk) => { process.stderr.write(chunk); log.write(chunk); });
    child.once('error', reject);
    child.once('close', (code) => accept(code));
  });
  const execute = () => command === 'build'
    ? withDirectoryLock(resolve(artifactRoot, 'build.lock'), run)
    : run();
  const result = await (cacheableStages.has(command)
    ? runCached(resolve(cacheRoot, report.source.fingerprint + '-' + command.replaceAll(':', '-') + '.json'), execute)
    : Promise.resolve(execute()).then((exitCode) => ({ cached: false, exitCode }))).finally(() => new Promise((accept) => log.end(accept)));
  const { cached, exitCode } = result;
  if (cached) log.write('Cached successful stage for source fingerprint ' + report.source.fingerprint + '\n');
  stage.cached = cached;
  stage.exitCode = exitCode;
  stage.finishedAt = new Date().toISOString();
  return stage;
}
try {
  const preflight = commands.filter((command) => !['test:e2e', 'screenshot', 'proof'].includes(command));
  const browser = commands.filter((command) => !preflight.includes(command));
  const preflightStages = await Promise.all(preflight.map(runStage));
  const preflightFailures = preflightStages.filter(({ exitCode }) => exitCode !== 0);
  if (preflightFailures.length) throw new Error(preflightFailures.map((stage) => stage.command + ' failed (exit ' + stage.exitCode + ')').join('\n'));
  for (const command of browser) {
    const stage = await runStage(command);
    if (stage.exitCode !== 0) throw new Error(stage.command + ' failed (exit ' + stage.exitCode + ')');
  }
  report.source.finalFingerprint = await fingerprint();
  if (report.source.finalFingerprint !== report.source.fingerprint)
    throw new Error('Source files changed during verification. Rerun on the final changes.');
  report.assertionsPassed = true;
} catch (error) {
  report.error = error.message;
  process.exitCode = 1;
} finally {
  report.files = await artifacts(runDir);
  report.visualArtifacts = report.files.filter((entry) => /\.(png|gif)$/.test(entry.path)).map((entry) => entry.path);
  report.artifactsCaptured = report.visualArtifacts.length > 0;
  report.finishedAt = new Date().toISOString();
  const reportPath = resolve(runDir, 'report.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log('\nVerification report: ' + reportPath);
  console.log(report.assertionsPassed
    ? 'PASS: automated checks. Visual inspection remains required.'
    : 'FAIL: ' + report.error);
}
