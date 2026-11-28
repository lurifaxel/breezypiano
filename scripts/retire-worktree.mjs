import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSupabaseProjectId, repoRoot, supabaseInstanceDirectory, supabaseMetadataPath } from './supabase-local.mjs';

function run(command, args) {
  return execFileSync(command, args, { cwd: repoRoot, encoding: 'utf8' }).trim();
}

export function removeProjectResources(project, docker) {
  for (const kind of ['container', 'network', 'volume']) {
    const list = [kind, 'ls', '--quiet', '--filter', 'label=com.supabase.cli.project=' + project];
    if (kind === 'container') list.push('--all');
    const ids = docker(list).trim();
    if (ids) docker([kind, 'rm', ...ids.split(/\s+/)]);
    if (docker(list).trim()) throw new Error('Retirement left ' + kind + ' resources for ' + project);
  }
}

async function retire() {
  const gitDirectory = (flag) => run('git', ['rev-parse', '--path-format=absolute', flag]);
  if (gitDirectory('--git-dir') === gitDirectory('--git-common-dir')) {
    throw new Error('Retirement requires a linked task worktree.');
  }
  const project = createSupabaseProjectId(repoRoot);
  const metadata = JSON.parse(await readFile(supabaseMetadataPath(repoRoot), 'utf8'));
  if (metadata.mode !== 'persistent' || metadata.projectId !== project || process.argv[2] !== project) {
    throw new Error('Supply the matching persistent projectId from supabase:status.');
  }
  const config = await readFile(resolve(supabaseInstanceDirectory(repoRoot), 'supabase/config.toml'), 'utf8');
  if (config.match(/^project_id\s*=\s*"([^"]+)"/m)?.[1] !== project) {
    throw new Error('The generated Supabase config points to another project.');
  }
  // The regular stop also releases this worktree’s port reservations.
  run(process.execPath, ['scripts/supabase-local.mjs', 'stop']);
  removeProjectResources(project, (args) => run('docker', args));
  console.log('Retired Docker resources for ' + project);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await retire();
