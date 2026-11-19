import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { POST } from '../app/api/ai/route.ts';

const url = process.env.BREEZYPIANO_TEST_SUPABASE_URL;
const anonKey = process.env.BREEZYPIANO_TEST_SUPABASE_ANON_KEY;
const serviceKey = process.env.BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY;

void test('AI-CREDIT-002 / ACCOUNT-016: a free signed-in account can use managed AI and concurrent requests respect its balance', async (t) => {
  assert.ok(url && anonKey && serviceKey, 'ACCOUNT-016: isolated local Supabase credentials are required');
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    BREEZYPIANO_AI_MONTHLY_CREDITS: process.env.BREEZYPIANO_AI_MONTHLY_CREDITS,
  };
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonymous = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const createdUserId = { value: undefined };
  const fixtureId = process.env.BREEZYPIANO_TEST_FIXTURE_ID ?? randomUUID();
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    OPENAI_API_KEY: 'integration-test-key',
    BREEZYPIANO_AI_MONTHLY_CREDITS: '2',
  });
  t.after(async () => {
    try {
      if (createdUserId.value) {
        const { error } = await admin.auth.admin.deleteUser(createdUserId.value);
        assert.equal(error, null, 'ACCOUNT-016: integration user cleanup succeeds');
      }
    } finally {
      for (const [key, value] of Object.entries(env)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });

  const email = `credits-${fixtureId}@example.test`;
  const password = `Piano-${randomUUID()}-A1!`;
  const { data: createdUser, error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(createError, null, 'ACCOUNT-016: local auth creates the integration user');
  createdUserId.value = createdUser.user.id;
  const { data: sessionData, error: signInError } = await anonymous.auth.signInWithPassword({ email, password });
  assert.equal(signInError, null, 'ACCOUNT-016: integration user receives a real access token');
  const accessToken = sessionData.session?.access_token;
  assert.ok(accessToken, 'ACCOUNT-016: sign-in returns an access token');
  const { data: entitlement, error: entitlementError } = await admin
    .from('account_entitlements')
    .select('tier')
    .eq('user_id', sessionData.user.id)
    .maybeSingle();
  assert.equal(entitlementError, null, 'AI-CREDIT-002: entitlement lookup succeeds');
  assert.equal(entitlement, null, 'AI-CREDIT-002: a new free account has no paid entitlement');

  const activityEvent = {
    id: randomUUID(),
    user_id: sessionData.user.id,
    occurred_at: new Date().toISOString(),
    kind: 'note_on',
    song_id: `${fixtureId}-song`,
    attempt_id: `${fixtureId}-attempt`,
    event: { pitch: 60, source: 'midi' },
  };
  const { data: savedActivity, error: activityError } = await anonymous
    .from('practice_activity_events')
    .upsert(activityEvent, { onConflict: 'user_id,id', ignoreDuplicates: true })
    .select('id')
    .single();
  assert.equal(activityError, null, 'ACTIVITY-005: signed-in users can append their activity events');
  assert.equal(savedActivity.id, activityEvent.id, 'ACTIVITY-005: event identity is preserved');
  const { error: duplicateActivityError } = await anonymous.from('practice_activity_events')
    .upsert(activityEvent, { onConflict: 'user_id,id', ignoreDuplicates: true });
  assert.equal(duplicateActivityError, null, 'ACTIVITY-006: import retry ignores duplicate event IDs under append-only RLS');
  const { data: ownActivity, error: ownActivityError } = await anonymous.from('practice_activity_events').select('id').eq('id', activityEvent.id);
  assert.equal(ownActivityError, null, 'ACTIVITY-005: account owner can read their timeline');
  assert.deepEqual(ownActivity, [{ id: activityEvent.id }], 'ACTIVITY-005: account owner sees their activity events');
  const unowned = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: invisibleActivity, error: readActivityError } = await unowned.from('practice_activity_events').select('id');
  assert.equal(readActivityError, null, 'ACTIVITY-005: anonymous reads are allowed by the query');
  assert.deepEqual(invisibleActivity, [], 'ACTIVITY-005: RLS hides another user\'s timeline');

  const originalFetch = globalThis.fetch;
  let providerCalls = 0;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const requestUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (requestUrl.startsWith('https://api.openai.com/')) {
      providerCalls += 1;
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer integration-test-key');
      return new Response('data: {"type":"response.output_text.delta","delta":"Ready."}\n\ndata: {"type":"response.completed","response":{"output":[]}}\n\n', {
        headers: { 'content-type': 'text/event-stream' },
      });
    }
    return originalFetch(input, init);
  });

  const responses = await Promise.all(Array.from({ length: 5 }, () => POST(new Request('https://app.example.test/api/ai', {
    method: 'POST',
    headers: { authorization: `Bearer ${accessToken}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
  }))));
  const statuses = responses.map((response) => response.status).sort((left, right) => left - right);
  await Promise.all(responses.map((response) => response.text()));
  assert.deepEqual(statuses, [200, 200, 429, 429, 429], 'ACCOUNT-016: only two concurrent requests consume credits');
  assert.equal(providerCalls, 2, 'ACCOUNT-016: rejected requests never call the AI provider');

  const { data: account, error: accountError } = await admin.from('ai_credit_accounts').select('balance').eq('user_id', sessionData.user.id).single();
  assert.equal(accountError, null, 'ACCOUNT-016: credit account is persisted in PostgreSQL');
  assert.equal(account.balance, 0, 'ACCOUNT-016: database balance reaches zero without overdraft');
  const { count, error: ledgerError } = await admin.from('ai_credit_ledger').select('*', { count: 'exact', head: true }).eq('user_id', sessionData.user.id);
  assert.equal(ledgerError, null, 'ACCOUNT-016: credit ledger is readable by the service role');
  assert.equal(count, 2, 'ACCOUNT-016: PostgreSQL records one debit per accepted request');
});
