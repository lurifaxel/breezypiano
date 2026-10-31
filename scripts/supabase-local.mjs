import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, lstat, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const supabaseRoot = resolve(repoRoot, 'supabase');
const localDevEntitlementSql = resolve(supabaseRoot, 'local-dev-entitlement.sql');
const ephemeralRunId = () => process.env.BREEZYPIANO_SUPABASE_RUN_ID ?? '';
const isEphemeral = () => Boolean(ephemeralRunId());
const googleOAuthCallbackUrl = (apiPort) => `http://127.0.0.1:${apiPort}/auth/v1/callback`;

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
  const hash = createHash('sha256').update(`${absolutePath}\0${ephemeralRunId()}`).digest('hex').slice(0, 8);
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
  const base = 55000 + (hash % 1053) * 10;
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

const portLockRoot = resolve(tmpdir(), 'breezypiano-supabase-port-locks');

const reservationOwner = (worktreePath) => {
  const absolutePath = resolve(worktreePath);
  return isEphemeral() ? `${absolutePath}\0${createSupabaseProjectId(worktreePath)}` : absolutePath;
};

function portsFromBase(base) {
  return {
    SHADOW_PORT: base, API_PORT: base + 1, DB_PORT: base + 2,
    STUDIO_PORT: base + 3, SMTP_PORT: base + 4, ANALYTICS_PORT: base + 7,
    POOLER_PORT: base + 9,
  };
}

export function portAvailable(port) {
  const listener = spawnSync('lsof', ['-nP', '-t', `-iTCP:${port}`, '-sTCP:LISTEN'], { encoding: 'utf8' });
  if (listener.status === 0 && listener.stdout.trim()) return Promise.resolve(false);
  return new Promise((resolveAvailability) => {
    const server = createServer();
    server.once('error', () => resolveAvailability(false));
    server.listen(port, '0.0.0.0', () => server.close(() => resolveAvailability(true)));
  });
}

async function portsAvailable(ports) {
  return (await Promise.all(Object.values(ports).map(portAvailable))).every(Boolean);
}

const wait = (milliseconds) => new Promise((resolveWait) => setTimeout(resolveWait, milliseconds));

async function lockOwner(lock) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const owner = await readFile(resolve(lock, 'worktree'), 'utf8').catch(() => '');
    if (owner) return owner;
    await wait(10);
  }
  return '';
}

function worktreeStackIsRunning(worktreePath) {
  const instance = supabaseInstanceDirectory(worktreePath);
  return spawnSync('supabase', ['--workdir', instance, 'status'], { cwd: repoRoot, stdio: 'ignore', timeout: 5000 }).status === 0;
}

export async function allocateWorktreePorts(worktreePath) {
  const absolutePath = resolve(worktreePath);
  const reservation = reservationOwner(worktreePath);
  if (!isEphemeral()) {
    const container = `supabase_db_${createSupabaseProjectId(worktreePath)}`;
    const result = spawnSync('docker', ['inspect', '--format', '{{(index (index .HostConfig.PortBindings "5432/tcp") 0).HostPort}}', container], { encoding: 'utf8' });
    const databasePort = Number(result.stdout?.trim());
    if (result.status === 0 && Number.isInteger(databasePort) && databasePort >= 55002 && databasePort <= 65522 && databasePort % 10 === 2)
      return portsFromBase(databasePort - 2);
    const saved = await readFile(supabaseMetadataPath(worktreePath), 'utf8').then(JSON.parse).catch(() => null);
    if (saved?.ports && await worktreeStackIsRunning(worktreePath)) return saved.ports;
  }
  const preferred = createWorktreePorts(absolutePath).SHADOW_PORT;
  await mkdir(portLockRoot, { recursive: true });
  for (let offset = 0; offset < 1053; offset += 1) {
    const base = 55000 + ((preferred - 55000) / 10 + offset) % 1053 * 10;
    const ports = portsFromBase(base);
    const lock = resolve(portLockRoot, String(base));
    let claimed = false;
    try {
      await mkdir(lock);
      await writeFile(resolve(lock, 'worktree'), reservation);
      claimed = true;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const currentOwner = await lockOwner(lock);
      if (currentOwner !== reservation) continue;
      if (await portsAvailable(ports) || worktreeStackIsRunning(absolutePath)) return ports;
      await rm(lock, { recursive: true, force: true });
    }
    if (claimed && await portsAvailable(ports)) return ports;
    if (claimed) await rm(lock, { recursive: true, force: true });
  }
  throw new Error('No available Supabase port block remains');
}

async function releaseWorktreePorts(worktreePath) {
  const owner = reservationOwner(worktreePath);
  const entries = await readdir(portLockRoot, { withFileTypes: true }).catch((error) => error.code === 'ENOENT' ? [] : Promise.reject(error));
  await Promise.all(entries.filter((entry) => entry.isDirectory()).map(async (entry) => {
    const lock = resolve(portLockRoot, entry.name);
    const currentOwner = await readFile(resolve(lock, 'worktree'), 'utf8').catch(() => '');
    if (currentOwner === owner) await rm(lock, { recursive: true, force: true });
  }));
}

export function supabaseInstanceDirectory(worktreePath) {
  return resolve(worktreePath, '.supabase', 'worktrees', createSupabaseProjectId(worktreePath));
}

export function supabaseMetadataPath(worktreePath) {
  return resolve(supabaseInstanceDirectory(worktreePath), 'instance.json');
}

export function supabaseLocalSeedArgs(instance, sqlFile) {
  return ['--workdir', instance, 'db', 'query', '--local', '--file', sqlFile];
}

export async function syncSupabaseEnvironment(worktreePath, instance) {
  const source = resolve(worktreePath, 'web', '.env');
  const contents = await readFile(source, 'utf8').catch((error) => error.code === 'ENOENT' ? null : Promise.reject(error));
  if (contents === null) return;
  const destination = resolve(instance, '.env');
  await writeFile(destination, contents, { mode: 0o600 });
  await chmod(destination, 0o600);
}

export function createSupabaseStatusReport({ projectId, instance, ports, running, configured }) {
  return {
    projectId,
    instance,
    ports,
    googleOAuthCallbackUrl: googleOAuthCallbackUrl(ports.API_PORT),
    running,
    health: running ? 'healthy' : 'stopped',
    configured,
  };
}

export const stopAndCleanup = async (stop, release, remove = async () => {}) => {
  let failure;
  try { await stop(); } catch (error) { failure = error; }
  try { await release(); } catch (error) { failure ??= error; }
  try { await remove(); } catch (error) { failure ??= error; }
  if (failure) throw failure;
};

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

export function redactSupabaseOutput(output) {
  return output
    .replace(/(["']?(?:[A-Z][A-Z0-9_]*(?:KEY(?:_ID)?|SECRET|PASSWORD|TOKEN)|DB_URL|DATABASE_URL)["']?\s*[:=]\s*["']?)[^,"'\s}]+["']?/g, '$1[redacted]')
    .replace(/^(\s*(?:DB URL|Publishable key|Secret key|S3 Access Key(?: ID)?|S3 Secret Key|JWT secret|Anon key|Service role key)\s*:\s*).+$/gim, '$1[redacted]')
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[redacted]');
}

export function createSupabaseOutputForwarder(write) {
  let pending = '';
  return {
    write(chunk) {
      pending += chunk.toString();
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) write(redactSupabaseOutput(line) + '\n');
    },
    flush() {
      if (pending) write(redactSupabaseOutput(pending) + '\n');
      pending = '';
    },
  };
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
  const projectId = createSupabaseProjectId(worktreePath);
  const instanceSupabaseRoot = resolve(instance, 'supabase');
  const ports = await allocateWorktreePorts(worktreePath);
  await mkdir(instanceSupabaseRoot, { recursive: true });
  await syncSupabaseEnvironment(worktreePath, instance);
  const source = await readFile(resolve(supabaseRoot, 'config.toml'), 'utf8');
  await writeFile(resolve(instanceSupabaseRoot, 'config.toml'), createWorktreeConfig(source, projectId, ports));
  await writeFile(supabaseMetadataPath(worktreePath), JSON.stringify({ projectId, instance, ports, mode: isEphemeral() ? 'ephemeral' : 'persistent' }, null, 2) + '\n', { mode: 0o600 });
  for (const name of ['migrations', 'seed.sql', 'templates']) {
    const target = resolve(instanceSupabaseRoot, name);
    try { await symlink(resolve(supabaseRoot, name), target); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  return { instance, ports };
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

function streamSupabase(args) {
  return new Promise((accept, reject) => {
    const child = spawn('supabase', args, { cwd: repoRoot, stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout = createSupabaseOutputForwarder((line) => process.stdout.write(line));
    const stderr = createSupabaseOutputForwarder((line) => process.stderr.write(line));
    child.stdout.on('data', (chunk) => stdout.write(chunk));
    child.stderr.on('data', (chunk) => stderr.write(chunk));
    child.once('error', reject);
    child.once('close', (code, signal) => {
      stdout.flush();
      stderr.flush();
      if (code === 0) accept();
      else reject(new Error(`supabase ${args.join(' ')} failed with ${code ?? signal ?? 'an unknown error'}`));
    });
  });
}

async function readLocalEnv(worktreePath) {
  const path = resolve(worktreePath, 'web', '.env.local');
  try { return parseSupabaseEnv(await readFile(path, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
}

export function mergeLocalEnv(existing, values) {
  return {
    ...existing,
    ...values,
    BREEZYPIANO_AI_MONTHLY_CREDITS: existing.BREEZYPIANO_AI_MONTHLY_CREDITS ?? '100',
  };
}

const envValue = (value) => {
  const stringValue = String(value);
  return /^[A-Za-z0-9_./:-]+$/.test(stringValue) ? stringValue : JSON.stringify(stringValue);
};

export function mergeLocalEnvText(existingText, values) {
  const mergedValues = { ...values, BREEZYPIANO_AI_MONTHLY_CREDITS: values.BREEZYPIANO_AI_MONTHLY_CREDITS ?? '100' };
  const written = new Set();
  const lines = existingText.split(/\r?\n/).map((line) => {
    const match = line.match(/^([A-Z][A-Z0-9_]*)=(.*)$/);
    if (!match || !(match[1] in mergedValues)) return line;
    written.add(match[1]);
    return `${match[1]}=${envValue(mergedValues[match[1]])}`;
  }).filter((line, index, all) => !(index === all.length - 1 && line === ''));
  for (const [name, value] of Object.entries(mergedValues)) if (!written.has(name)) lines.push(`${name}=${envValue(value)}`);
  return lines.concat('').join('\n');
}

async function writeLocalEnv(worktreePath, values) {
  const path = resolve(worktreePath, 'web', '.env.local');
  const existingText = await readFile(path, 'utf8').catch((error) => error.code === 'ENOENT' ? '' : Promise.reject(error));
  await writeFile(path, mergeLocalEnvText(existingText, values), { mode: 0o600 });
  await chmod(path, 0o600);
}

export async function supabaseContext(worktreePath = repoRoot) {
  const { instance, ports } = await ensureInstance(worktreePath);
  const rawValues = parseSupabaseEnv(runSupabase(supabaseStatusArgs(instance), { capture: true }));
  const names = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
  const values = Object.fromEntries(names.map((name) => [name, rawValues[name] ?? '']));
  for (const name of names) {
    if (!values[name]) throw new Error(`Supabase status did not provide ${name}`);
  }
  return { instance, projectId: createSupabaseProjectId(worktreePath), ports, values };
}

async function migrations() {
  return (await readdir(resolve(supabaseRoot, 'migrations'))).filter((name) => name.endsWith('.sql')).sort();
}

async function main() {
  const command = process.argv[2];
  const worktreePath = repoRoot;
  if (command === 'status') {
    const instance = supabaseInstanceDirectory(worktreePath);
    const projectId = createSupabaseProjectId(worktreePath);
    const saved = await readFile(supabaseMetadataPath(worktreePath), 'utf8').then(JSON.parse).catch(() => null);
    const ports = saved?.ports ?? createWorktreePorts(worktreePath);
    let running = false;
    let values = {};
    try {
      values = parseSupabaseEnv(runSupabase(supabaseStatusArgs(instance), { capture: true }));
      running = true;
    } catch {
      // A stopped or unavailable stack is represented in the JSON report.
    }
    const localEnv = await readLocalEnv(worktreePath);
    const configured = running && ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY']
      .every((name) => localEnv[name] === values[name]);
    console.log(JSON.stringify(createSupabaseStatusReport({ projectId, instance, ports, running, configured }), null, 2));
    if (!running) process.exitCode = 1;
    return;
  }
  if (command === 'stop') {
    const instance = supabaseInstanceDirectory(worktreePath);
    const instanceExists = await lstat(instance).then(() => true).catch((error) => error.code === 'ENOENT' ? false : Promise.reject(error));
    await stopAndCleanup(
      () => {
        if (!isEphemeral() || instanceExists) {
          const args = ['stop', '--workdir', instance];
          if (isEphemeral()) args.push('--no-backup', '--yes');
          runSupabase(args, { capture: true });
        }
      },
      () => releaseWorktreePorts(worktreePath),
      () => isEphemeral() ? rm(instance, { recursive: true, force: true }) : undefined,
    );
    return;
  }
  const { instance } = await ensureInstance(worktreePath);
  if (command === 'start') {
    await streamSupabase(['--workdir', instance, 'start']);
    const context = await supabaseContext(worktreePath);
    await writeLocalEnv(worktreePath, context.values);
    console.log(JSON.stringify({
      projectId: context.projectId,
      ports: context.ports,
      googleOAuthCallbackUrl: googleOAuthCallbackUrl(context.ports.API_PORT),
      envFile: 'web/.env.local',
    }, null, 2));
    return;
  }
  if (command === 'reset') {
    await streamSupabase(['--workdir', instance, 'db', 'reset', '--local', '--yes']);
    if (!isEphemeral()) await streamSupabase(supabaseLocalSeedArgs(instance, localDevEntitlementSql));
    console.log(JSON.stringify({ projectId: createSupabaseProjectId(worktreePath), migration: (await migrations()).at(-1) }, null, 2));
    return;
  }
  if (command === 'seed-local-account') {
    if (isEphemeral()) throw new Error('Local development entitlements are disabled for ephemeral Supabase projects');
    await streamSupabase(supabaseLocalSeedArgs(instance, localDevEntitlementSql));
    console.log(JSON.stringify({ projectId: createSupabaseProjectId(worktreePath), localAccountSeeded: true }, null, 2));
    return;
  }
  if (command === 'migrate') {
    await streamSupabase(['--workdir', instance, 'migration', 'up', '--local']);
    console.log(JSON.stringify({ projectId: createSupabaseProjectId(worktreePath), migration: (await migrations()).at(-1) }, null, 2));
    return;
  }
  if (command === 'check') {
    const context = await supabaseContext(worktreePath);
    const localEnv = await readLocalEnv(worktreePath);
    for (const name of Object.keys(context.values)) {
      if (localEnv[name] !== context.values[name]) throw new Error(`web/.env.local has stale or missing ${name}; run npm run supabase:start`);
    }
    console.log(JSON.stringify({ projectId: context.projectId, ports: context.ports, configured: true }, null, 2));
    return;
  }
  if (command === 'env') {
    const context = await supabaseContext(worktreePath);
    console.log(Object.entries(context.values).map(([name, value]) => `${name}=${JSON.stringify(value)}`).join('\n'));
    return;
  }
  throw new Error('Usage: node scripts/supabase-local.mjs <start|stop|reset|migrate|check|status|env>');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
