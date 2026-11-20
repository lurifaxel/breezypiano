import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const runGit = (args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'buffer' });
const sourcePath = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const changed = new Set();

function addPaths(output) {
  for (const path of output.toString().split('\0')) {
    if (sourcePath.test(path)) changed.add(path);
  }
}

if (process.env.BREEZYPIANO_DIFF_BASE) {
  addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMRT', process.env.BREEZYPIANO_DIFF_BASE, 'HEAD']));
} else {
  const branch = execFileSync('git', ['branch', '--show-current'], { cwd: repoRoot, encoding: 'utf8' }).trim();
  const range = process.env.GITHUB_BASE_REF ? 'HEAD^1..HEAD' : branch === 'main' ? 'HEAD^..HEAD' : 'main...HEAD';
  try {
    addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMRT', range]));
  } catch {
    addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMRT', 'HEAD^..HEAD']));
  }
}
addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMRT', 'HEAD']));
addPaths(runGit(['ls-files', '--others', '--exclude-standard', '-z']));

const eslint = resolve(repoRoot, 'web/node_modules/eslint/bin/eslint.js');
const config = resolve(repoRoot, 'web/eslint.config.js');
const baseline = spawnSync(process.execPath, [
  eslint, '--config', config, '--ignore-pattern', 'web/.vercel/**', 'web', 'scripts', '--suppressions-location', 'web/eslint-suppressions.json',
], { cwd: repoRoot, stdio: 'inherit' });
if (baseline.error) throw baseline.error;
if (baseline.status !== 0) process.exit(baseline.status ?? 1);

if (changed.size === 0) {
  console.log('No changed JavaScript or TypeScript files to check without suppressions.');
  process.exit(0);
}

const touched = spawnSync(process.execPath, [eslint, '--config', config, ...changed], {
  cwd: repoRoot,
  stdio: 'inherit',
});
if (touched.error) throw touched.error;
process.exit(touched.status ?? 1);
