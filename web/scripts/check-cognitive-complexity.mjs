import { execFileSync, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = resolve(webRoot, '..');
const runGit = (args) => execFileSync('git', args, { cwd: repoRoot, encoding: 'buffer' });
const branch = execFileSync('git', ['branch', '--show-current'], { cwd: repoRoot, encoding: 'utf8' }).trim();
const base = process.env.GITHUB_BASE_REF
  ? `origin/${process.env.GITHUB_BASE_REF}`
  : branch === 'main'
    ? 'HEAD^'
    : 'main';
const paths = new Set();

function addPaths(output) {
  for (const path of output.toString().split('\0')) {
    if (/\.(?:[cm]?[jt]s|[jt]sx)$/.test(path)) paths.add(resolve(repoRoot, path));
  }
}

try {
  addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMR', `${base}...HEAD`]));
} catch {
  addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMR', 'HEAD^...HEAD']));
}
addPaths(runGit(['diff', '--name-only', '-z', '--diff-filter=ACMR', 'HEAD']));
addPaths(runGit(['ls-files', '--others', '--exclude-standard', '-z']));

if (paths.size === 0) {
  console.log('No changed JavaScript or TypeScript files to check.');
  process.exit(0);
}

const eslint = resolve(webRoot, 'node_modules/eslint/bin/eslint.js');
const result = spawnSync(process.execPath, [
  eslint,
  '--config', resolve(webRoot, 'eslint.config.js'),
  ...paths,
], { cwd: repoRoot, stdio: 'inherit' });

if (result.error) throw result.error;
process.exit(result.status ?? 1);
