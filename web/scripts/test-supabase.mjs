import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import { supabaseContext } from '../../scripts/supabase-local.mjs';

const context = await supabaseContext();
const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(context.values.NEXT_PUBLIC_SUPABASE_URL, context.values.SUPABASE_SERVICE_ROLE_KEY, { auth });

const suffix = randomUUID();
const users = [
  { email: `harness-one-${suffix}@example.test`, password: `Harness-${suffix}` },
  { email: `harness-two-${suffix}@example.test`, password: `Harness-${suffix}` },
];
const created = [];

try {
  for (const credentials of users) {
    const { data, error } = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
    if (error) throw error;
    created.push(data.user.id);
  }

  const clients = [];
  for (const credentials of users) {
    const client = createClient(context.values.NEXT_PUBLIC_SUPABASE_URL, context.values.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth });
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error) throw error;
    assert.ok(data.session, 'HARNESS-SUPABASE-003: local Auth returns a session');
    clients.push(client);
  }

  const snapshot = { songs: [{ id: 'harness-song', name: 'Local RLS proof' }], settings: { openAiKey: null } };
  const { error: insertError } = await clients[0].from('account_data').upsert({ user_id: created[0], data: snapshot });
  assert.equal(insertError, null, 'HARNESS-SUPABASE-003: user can write own account data');

  const { data: ownData, error: ownReadError } = await clients[0].from('account_data').select('data').eq('user_id', created[0]).single();
  assert.equal(ownReadError, null, 'HARNESS-SUPABASE-003: user can read own account data');
  assert.deepEqual(ownData.data, snapshot, 'HARNESS-SUPABASE-003: account data round-trips');

  const { data: otherData, error: otherReadError } = await clients[1].from('account_data').select('data').eq('user_id', created[0]);
  assert.equal(otherReadError, null, 'HARNESS-SUPABASE-004: RLS hides another user data');
  assert.deepEqual(otherData, [], 'HARNESS-SUPABASE-004: RLS returns no other user rows');

  const { error: forbiddenWriteError } = await clients[1].from('account_data').insert({ user_id: created[0], data: {} });
  assert.ok(forbiddenWriteError, 'HARNESS-SUPABASE-004: RLS rejects another user write');

  const { data: firstCredit, error: firstCreditError } = await admin.rpc('consume_ai_credits', {
    p_user_id: created[0], p_monthly_credits: 100, p_cost: 100,
  });
  assert.equal(firstCreditError, null, 'HARNESS-SUPABASE-003: credit RPC is available');
  assert.equal(firstCredit, true, 'HARNESS-SUPABASE-003: initial credit balance is available');

  const { data: secondCredit, error: secondCreditError } = await admin.rpc('consume_ai_credits', {
    p_user_id: created[0], p_monthly_credits: 100, p_cost: 1,
  });
  assert.equal(secondCreditError, null, 'HARNESS-SUPABASE-003: credit exhaustion RPC is available');
  assert.equal(secondCredit, false, 'HARNESS-SUPABASE-003: exhausted credits reject requests');

  console.log(JSON.stringify({ projectId: context.projectId, configured: true, users: 2, rls: true, credits: true }));
} finally {
  await Promise.all(created.map((id) => admin.auth.admin.deleteUser(id)));
}
