import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { supabaseContext } from '../../scripts/supabase-local.mjs';

const exec = promisify(execFile);
const webRoot = fileURLToPath(new URL('../', import.meta.url));
const repoRoot = resolve(webRoot, '..');
const sourceSupabase = resolve(repoRoot, 'supabase');
const workdir = await mkdtemp(join(tmpdir(), 'breezypiano-db-test-'));
const projectId = 'bp-test-' + randomUUID().slice(0, 8);
let started = false;
let interruptedBy;
let activeChild;
let activeChildCommand;
function handleSignal(signal) {
  if (interruptedBy) return;
  interruptedBy = signal;
  if (activeChildCommand === 'stop') return;
  try {
    activeChild?.kill(signal);
  } catch {
    // The child may have exited as the signal arrived.
  }
}
process.on('SIGINT', () => handleSignal('SIGINT'));
process.on('SIGTERM', () => handleSignal('SIGTERM'));

async function command(name, args, options = {}) {
  if (interruptedBy && args[0] !== 'stop')
    throw new Error('Database integration interrupted by ' + interruptedBy);
  const task = exec(name, args, { cwd: webRoot, timeout: 180_000, maxBuffer: 16 * 1024 * 1024, ...options });
  activeChild = task.child;
  activeChildCommand = args[0];
  try {
    return await task;
  } catch (error) {
    const diagnostic = typeof error.stderr === 'string' ? error.stderr.trim() : '';
    throw new Error(
      `${name} ${args[0]} failed with ${error.code ?? error.signal ?? 'an unknown error'}${diagnostic ? `:\n${diagnostic}` : ''}`,
    );
  } finally {
    if (activeChild === task.child) {
      activeChild = null;
      activeChildCommand = null;
    }
  }
}

async function freePort() {
  const { createServer } = await import('node:net');
  const server = createServer();
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', accept);
  });
  const { port } = server.address();
  await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
  return port;
}

function replaceSetting(config, section, name, value) {
  const start = config.indexOf(`[${section}]`);
  const end = config.indexOf('\n[', start + 1);
  if (start < 0) throw new Error(`Missing Supabase config section: ${section}`);
  const sectionText = config.slice(start, end < 0 ? undefined : end);
  const setting = new RegExp(`^${name} = \\d+$`, 'm');
  if (!setting.test(sectionText)) throw new Error(`Missing Supabase config setting: ${section}.${name}`);
  return config.slice(0, start) + sectionText.replace(setting, `${name} = ${value}`) + config.slice(end < 0 ? config.length : end);
}

async function prepareProject() {
  const projectSupabase = resolve(workdir, 'supabase');
  const migrationDirectory = resolve(projectSupabase, 'migrations');
  await mkdir(migrationDirectory, { recursive: true });
  for (const filename of await readdir(resolve(sourceSupabase, 'migrations'))) {
    await copyFile(resolve(sourceSupabase, 'migrations', filename), resolve(migrationDirectory, filename));
  }
  await copyFile(resolve(sourceSupabase, 'seed.sql'), resolve(projectSupabase, 'seed.sql'));

  const [apiPort, dbPort, shadowPort] = await Promise.all([freePort(), freePort(), freePort()]);
  let config = await readFile(resolve(sourceSupabase, 'config.toml'), 'utf8');
  config = config.replace(/^project_id = "[^"]+"$/m, `project_id = "${projectId}"`);
  config = replaceSetting(config, 'api', 'port', apiPort);
  config = replaceSetting(config, 'db', 'port', dbPort);
  config = replaceSetting(config, 'db', 'shadow_port', shadowPort);
  await writeFile(resolve(projectSupabase, 'config.toml'), config);
}

async function statusValue(status, ...names) {
  for (const name of names) if (typeof status[name] === 'string') return status[name];
  throw new Error(`Supabase status omitted ${names[0]}`);
}

async function main() {
  const reuseSupabase = process.env.BREEZYPIANO_REUSE_SUPABASE === '1';
  try {
    let url;
    let anonKey;
    let serviceKey;
    if (reuseSupabase) {
      const { values } = await supabaseContext(repoRoot);
      ({ NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey, SUPABASE_SERVICE_ROLE_KEY: serviceKey } = values);
      console.log('Using verification Supabase stack for database integration tests...');
    } else {
      await prepareProject();
      console.log('Starting isolated local Supabase for database integration tests...');
      started = true;
      await command(resolve(webRoot, 'node_modules/.bin/supabase'), [
        'start', '--workdir', workdir,
        '--exclude', 'realtime,storage-api,imgproxy,studio,mailpit,edge-runtime,logflare,vector,supavisor',
      ]);
      await command(resolve(webRoot, 'node_modules/.bin/supabase'), [
        'db', 'reset', '--workdir', workdir, '--local', '--no-seed',
      ]);
      const { stdout } = await command(resolve(webRoot, 'node_modules/.bin/supabase'), [
        'status', '--workdir', workdir, '--output', 'json',
      ]);
      const status = JSON.parse(stdout);
      url = await statusValue(status, 'API_URL', 'api_url', 'apiUrl');
      anonKey = await statusValue(status, 'ANON_KEY', 'anon_key', 'anonKey');
      serviceKey = await statusValue(status, 'SERVICE_ROLE_KEY', 'service_role_key', 'serviceRoleKey');
    }

    console.log('Running the AI route against local Auth and PostgreSQL...');
    await command(process.execPath, ['--test', 'integration/ai-credit.test.mjs'], {
      env: {
        ...process.env,
        BREEZYPIANO_TEST_SUPABASE_URL: url,
        BREEZYPIANO_TEST_SUPABASE_ANON_KEY: anonKey,
        BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY: serviceKey,
      },
    });
    console.log('PASS: real Supabase auth, route, credit RPC, and ledger integration');
    await command(process.execPath, ['--test', 'integration/spotify-routes.test.mjs'], {
      env: {
        ...process.env,
        BREEZYPIANO_TEST_SUPABASE_URL: url,
        BREEZYPIANO_TEST_SUPABASE_ANON_KEY: anonKey,
        BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY: serviceKey,
      },
    });
    console.log('PASS: Spotify OAuth callback, encrypted token storage, entitlement, and playback routes');
  } finally {
    try {
      if (started) {
        await command(resolve(webRoot, 'node_modules/.bin/supabase'), [
          'stop', '--workdir', workdir, '--project-id', projectId, '--no-backup',
        ]);
      }
    } finally {
      await rm(workdir, { recursive: true, force: true });
    }
  }
}
await main().catch((error) => {
  if (interruptedBy) console.error('Database integration interrupted by ' + interruptedBy);
  else console.error(error);
  process.exitCode = interruptedBy === 'SIGINT' ? 130 : interruptedBy === 'SIGTERM' ? 143 : 1;
});
