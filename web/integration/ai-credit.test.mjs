import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import { POST } from '../app/api/ai/route.ts';

const url = process.env.BREEZYPIANO_TEST_SUPABASE_URL;
const anonKey = process.env.BREEZYPIANO_TEST_SUPABASE_ANON_KEY;
const serviceKey = process.env.BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY;

void test('ACCOUNT-016: real AI route enforces monthly credits under concurrent requests', async (t) => {
  assert.ok(url && anonKey && serviceKey, 'ACCOUNT-016: isolated local Supabase credentials are required');
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    OPENAI_API_KEY: process.env.OPENAI_API_KEY,
    BREEZYPIANO_AI_MONTHLY_CREDITS: process.env.BREEZYPIANO_AI_MONTHLY_CREDITS,
  };
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: url,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: anonKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    OPENAI_API_KEY: 'integration-test-key',
    BREEZYPIANO_AI_MONTHLY_CREDITS: '2',
  });
  t.after(() => {
    for (const [key, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonymous = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = `credits-${randomUUID()}@example.test`;
  const password = `Piano-${randomUUID()}-A1!`;
  const { error: createError } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(createError, null, 'ACCOUNT-016: local auth creates the integration user');
  const { data: sessionData, error: signInError } = await anonymous.auth.signInWithPassword({ email, password });
  assert.equal(signInError, null, 'ACCOUNT-016: integration user receives a real access token');
  const accessToken = sessionData.session?.access_token;
  assert.ok(accessToken, 'ACCOUNT-016: sign-in returns an access token');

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
