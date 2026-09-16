import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, readFile, readdir, symlink, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const supabaseRoot = resolve(repoRoot, 'supabase');

const portKeys = [
  ['54320', 'SHADOW_PORT'],
  ['54321', 'API_PORT'],
  ['54322', 'DB_PORT'],
  ['54323', 'STUDIO_PORT'],
  ['54324', 'SMTP_PORT'],
  ['54327', 'ANALYTICS_PORT'],
  ['54329', 'POOLER_PORT'],
];

const unquote = (value) => {
  const trimmed = value.trim();
  if (trimmed.length >= 2 && ['"', "'"].includes(trimmed[0]) && trimmed.at(-1) === trimmed[0])
    return trimmed.slice(1, -1);
  return trimmed;
};

export function createSupabaseProjectId(worktreePath) {
  const absolutePath = resolve(worktreePath);
  const hash = createHash('sha256').update(absolutePath).digest('hex').slice(0, 8);
  return `breezypiano-worktree-${hash}`;
}

export function createWorktreeConfig(source, projectId, ports = {}) {
  let config = source.replace(/(^project_id\s*=\s*")[^"]*(")/m, `$1${projectId}$2`);
  for (const [defaultPort, key] of portKeys) {
    const port = ports[key];
    if (port === undefined) continue;
    config = config.replace(new RegExp(`(^|\\n)(port|shadow_port) = ${defaultPort}($|\\n)`), (match, prefix, field, suffix) => `${prefix}${field} = ${port}${suffix}`);
    config = config.replace(new RegExp(`(^|\\n)port = ${defaultPort}($|\\n)`), (match, prefix, suffix) => `${prefix}port = ${port}${suffix}`);
  }
  return config;
}

export function createWorktreePorts(worktreePath) {
  const hash = createHash('sha256').update(resolve(worktreePath)).digest().readUInt16BE(0);
  const base = 55000 + (hash % 300) * 10;
  return {
    SHADOW_PORT: base,
    API_PORT: base + 1,
    DB_PORT: base + 2,
    STUDIO_PORT: base + 3,
    SMTP_PORT: base + 4,
    ANALYTICS_PORT: base + 7,
    POOLER_PORT: base + 9,
  };
}

export function supabaseInstanceDirectory(worktreePath) {
  return resolve(worktreePath, '.supabase', 'worktrees', createSupabaseProjectId(worktreePath));
}

export function parseSupabaseEnv(output) {
  const aliases = {
    API_URL: 'NEXT_PUBLIC_SUPABASE_URL',
    ANON_KEY: 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    SERVICE_ROLE_KEY: 'SUPABASE_SERVICE_ROLE_KEY',
  };
  return Object.fromEntries(output.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    return match ? [[aliases[match[1]] ?? match[1], unquote(match[2])]] : [];
  }));
}

export function supabaseStatusArgs(workdir) {
  return [
    '--workdir', workdir, 'status', '-o', 'env',
    '--override-name', 'api.url=NEXT_PUBLIC_SUPABASE_URL',
    '--override-name', 'api.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY',
    '--override-name', 'auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY',
  ];
}

async function ensureInstance(worktreePath) {
  const instance = supabaseInstanceDirectory(worktreePath);
  const instanceSupabaseRoot = resolve(instance, 'supabase');
  await mkdir(instanceSupabaseRoot, { recursive: true });
  const source = await readFile(resolve(supabaseRoot, 'config.toml'), 'utf8');
  await writeFile(resolve(instanceSupabaseRoot, 'config.toml'), createWorktreeConfig(source, createSupabaseProjectId(worktreePath), createWorktreePorts(worktreePath)));
  for (const name of ['migrations', 'seed.sql']) {
    const target = resolve(instanceSupabaseRoot, name);
    try { await symlink(resolve(supabaseRoot, name), target); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  return instance;
}

function runSupabase(args, { capture = false } = {}) {
  const result = spawnSync('supabase', args, { cwd: repoRoot, encoding: 'utf8', stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = capture ? `${result.stdout ?? ''}${result.stderr ?? ''}`.trim() : '';
    throw new Error(`supabase ${args.join(' ')} failed${detail ? `: ${detail}` : ''}`);
  }
  return capture ? result.stdout : '';
}

async function readLocalEnv(worktreePath) {
  const path = resolve(worktreePath, 'web', '.env.local');
  try { return parseSupabaseEnv(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

async function writeLocalEnv(worktreePath, values) {
  const existing = await readLocalEnv(worktreePath);
  const output = [
    `NEXT_PUBLIC_SUPABASE_URL=${values.NEXT_PUBLIC_SUPABASE_URL}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${values.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${values.SUPABASE_SERVICE_ROLE_KEY}`,
    `OPENAI_API_KEY=${existing.OPENAI_API_KEY ?? ''}`,
    `BREEZYPIANO_AI_ALLOWLIST=${existing.BREEZYPIANO_AI_ALLOWLIST ?? ''}`,
    `BREEZYPIANO_AI_MONTHLY_CREDITS=${existing.BREEZYPIANO_AI_MONTHLY_CREDITS ?? '100'}`,
    '',
  ].join('\n');
  const path = resolve(worktreePath, 'web', '.env.local');
  await writeFile(path, output, { mode: 0o600 });
  await chmod(path, 0o600);
}

export async function supabaseContext(worktreePath = repoRoot) {
  const instance = await ensureInstance(worktreePath);
  const rawValues = parseSupabaseEnv(runSupabase(supabaseStatusArgs(instance), { capture: true }));
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const values = Object.fromEntries(names.map((name) => [name, rawValues[name] ?? '']));
  for (const name of names) {
    if (!values[name]) throw new Error(`Supabase status did not provide ${name}`);
  }
  return { instance, projectId: createSupabaseProjectId(worktreePath), ports: createWorktreePorts(worktreePath), values };
}

async function migrations() {
  return (await readdir(resolve(supabaseRoot, 'migrations'))).filter((name) => name.endsWith('.sql')).sort();
}

async function main() {
  const command = process.argv[2];
  const worktreePath = repoRoot;
  const instance = await ensureInstance(worktreePath);
  if (command === 'start') {
    runSupabase(['--workdir', instance, 'start'], { capture: true });
    const context = await supabaseContext(worktreePath);
    await writeLocalEnv(worktreePath, context.values);
    console.log(JSON.stringify({ projectId: context.projectId, ports: context.ports, envFile: 'web/.env.local' }, null, 2));
    return;
  }
  if (command === 'reset') {
    runSupabase(['--workdir', instance, 'db', 'reset', '--local', '--yes']);
    console.log(JSON.stringify({ projectId: createSupabaseProjectId(worktreePath), migration: (await migrations()).at(-1) }, null, 2));
    return;
  }
  if (command === 'check') {
    const context = await supabaseContext(worktreePath);
    const localEnv = await readLocalEnv(worktreePath);
    for (const name of Object.keys(context.values)) {
      if (!localEnv[name]) throw new Error(`web/.env.local is missing ${name}; run npm run supabase:start`);
    }
    console.log(JSON.stringify({ projectId: context.projectId, ports: context.ports, configured: true }, null, 2));
    return;
  }
  if (command === 'env') {
    const context = await supabaseContext(worktreePath);
    console.log(Object.entries(context.values).map(([name, value]) => `${name}=${JSON.stringify(value)}`).join('\n'));
    return;
  }
  throw new Error('Usage: node scripts/supabase-local.mjs <start|reset|check|env>');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
