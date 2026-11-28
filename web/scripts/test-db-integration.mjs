import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

import { supabaseContext } from '../../scripts/supabase-local.mjs';

const exec = promisify(execFile);
const webRoot = fileURLToPath(new URL('../', import.meta.url));
const { projectId, values } = await supabaseContext(resolve(webRoot, '..'));
const testFiles = ['integration/ai-credit.test.mjs', 'integration/spotify-routes.test.mjs', 'integration/account-conflicts.test.mjs'];

console.log(`Running database integration tests against worktree Supabase ${projectId}...`);
for (const file of testFiles) {
  const { stdout, stderr } = await exec(process.execPath, ['--test', file], {
    cwd: webRoot,
    timeout: 180_000,
    maxBuffer: 16 * 1024 * 1024,
    env: {
      ...process.env,
      BREEZYPIANO_TEST_SUPABASE_URL: values.NEXT_PUBLIC_SUPABASE_URL,
      BREEZYPIANO_TEST_SUPABASE_ANON_KEY: values.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY: values.SUPABASE_SERVICE_ROLE_KEY,
    },
  });
  if (stdout) process.stdout.write(stdout);
  if (stderr) process.stderr.write(stderr);
}
console.log('PASS: real Supabase auth, route, credit RPC, ledger, and Spotify integrations');
