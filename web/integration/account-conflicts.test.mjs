import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createClient } from '@supabase/supabase-js';

const url = process.env.BREEZYPIANO_TEST_SUPABASE_URL;
const anonKey = process.env.BREEZYPIANO_TEST_SUPABASE_ANON_KEY;
const serviceKey = process.env.BREEZYPIANO_TEST_SUPABASE_SERVICE_ROLE_KEY;
const auth = { persistSession: false, autoRefreshToken: false };
const fixtureId = process.env.BREEZYPIANO_TEST_FIXTURE_ID ?? randomUUID();
const conflictTimeout = () => AbortSignal.timeout(2_000);

const snapshotFor = (userId, showNoteNames) => ({
  userSettings: [{ user_id: userId, show_note_names: showNoteNames }],
  songs: [],
  songGroups: [],
  songGroupMembers: [],
  pinnedChords: [],
  practiceResults: [],
  conversations: [],
  messages: [],
  memories: [],
});

async function createPaidAccount(t, label) {
  assert.ok(
    url && anonKey && serviceKey,
    'ACCOUNT-097: isolated local Supabase credentials are required',
  );
  const admin = createClient(url, serviceKey, { auth });
  const email = `account-conflict-${fixtureId}-${label}-${randomUUID()}@example.test`;
  const password = `Piano-${randomUUID()}-A1!`;
  const { data: created, error: createError } =
    await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(
    createError,
    null,
    'ACCOUNT-097: local Auth creates a paid test account',
  );
  const userId = created.user.id;
  t.after(async () => {
    const { error } = await admin.auth.admin.deleteUser(userId);
    assert.equal(
      error,
      null,
      'ACCOUNT-097: local Auth test account is cleaned up',
    );
  });

  const { error: entitlementError } = await admin
    .from('account_entitlements')
    .insert({ user_id: userId, tier: 'pianista' });
  assert.equal(
    entitlementError,
    null,
    'ACCOUNT-097: the test account receives local paid entitlement',
  );
  const client = createClient(url, anonKey, { auth });
  const { error: signInError } = await client.auth.signInWithPassword({
    email,
    password,
  });
  assert.equal(
    signInError,
    null,
    'ACCOUNT-097: test account gets a real local access token',
  );
  return { admin, client, email, password, userId };
}

async function createInitialRevision(client, userId) {
  const { data, error } = await client.rpc('replace_account_snapshot', {
    p_snapshot: snapshotFor(userId, true),
    p_preserve_chats: false,
    p_expected_revision: null,
  });
  assert.equal(
    error,
    null,
    'ACCOUNT-097: the initial snapshot is saved successfully',
  );
  assert.equal(
    typeof data,
    'string',
    'ACCOUNT-097: the initial snapshot returns its revision',
  );
  return data;
}

void test(
  'ACCOUNT-098: concurrent first snapshot and chat writes yield one PT409 conflict and advancing revisions',
  { timeout: 20_000 },
  async (t) => {
    const { client, email, password, userId } = await createPaidAccount(
      t,
      'first-write',
    );
    const secondClient = createClient(url, anonKey, { auth });
    const { error: signInError } = await secondClient.auth.signInWithPassword({
      email,
      password,
    });
    assert.equal(
      signInError,
      null,
      'ACCOUNT-098: second client signs in as the same local account',
    );
    const conversationId = randomUUID();
    const timestamp = new Date().toISOString();
    const writes = [
      {
        kind: 'snapshot',
        request: client
          .rpc('replace_account_snapshot', {
            p_snapshot: snapshotFor(userId, true),
            p_preserve_chats: false,
            p_expected_revision: null,
          })
          .abortSignal(conflictTimeout()),
      },
      {
        kind: 'chats',
        request: secondClient
          .rpc('replace_account_chats', {
            p_snapshot: {
              conversations: [
                {
                  user_id: userId,
                  id: conversationId,
                  name: 'Initial chat',
                  created_at: timestamp,
                  updated_at: timestamp,
                },
              ],
              messages: [],
            },
            p_expected_revision: null,
          })
          .abortSignal(conflictTimeout()),
      },
    ];
    const results = await Promise.all(writes.map(({ request }) => request));
    const successes = results
      .map((result, index) => ({ result, index }))
      .filter(({ result }) => !result.error);
    const conflicts = results
      .map((result, index) => ({ result, index }))
      .filter(({ result }) => result.error);
    assert.equal(
      successes.length,
      1,
      'ACCOUNT-098: exactly one first writer creates the account revision',
    );
    assert.equal(
      conflicts.length,
      1,
      'ACCOUNT-098: the other first writer is rejected',
    );
    assert.equal(
      conflicts[0].result.status,
      409,
      'ACCOUNT-098: first-write conflict is HTTP 409',
    );
    assert.equal(
      conflicts[0].result.error.code,
      'PT409',
      'ACCOUNT-098: first-write conflict uses PT409',
    );

    const { data: settings, error: settingsError } = await client
      .from('user_settings')
      .select('updated_at,show_note_names')
      .eq('user_id', userId)
      .single();
    assert.equal(
      settingsError,
      null,
      'ACCOUNT-098: exactly one initial revision remains stored',
    );
    if (successes[0].index === 0) {
      assert.equal(
        settings.show_note_names,
        true,
        'ACCOUNT-098: the winning snapshot remains intact',
      );
    } else {
      const { data: conversations, error: conversationError } = await client
        .from('conversations')
        .select('id,name')
        .eq('user_id', userId);
      assert.equal(
        conversationError,
        null,
        'ACCOUNT-098: the winning first chat remains readable',
      );
      assert.deepEqual(
        conversations,
        [{ id: conversationId, name: 'Initial chat' }],
        'ACCOUNT-098: the winning chat is not erased by the competing snapshot',
      );
    }

    const nextSave = await client.rpc('replace_account_snapshot', {
      p_snapshot: snapshotFor(userId, !settings.show_note_names),
      p_preserve_chats: true,
      p_expected_revision: settings.updated_at,
    });
    assert.equal(
      nextSave.error,
      null,
      'ACCOUNT-098: a later save succeeds with the current revision',
    );
    const { data: advancedSettings, error: advancedError } = await client
      .from('user_settings')
      .select('updated_at')
      .eq('user_id', userId)
      .single();
    assert.equal(
      advancedError,
      null,
      'ACCOUNT-098: the advanced revision is readable',
    );
    assert.ok(
      Date.parse(advancedSettings.updated_at) > Date.parse(settings.updated_at),
      'ACCOUNT-098: successful revisions strictly advance',
    );
  },
);

void test(
  'ACCOUNT-097: concurrent snapshot writes return one PT409 conflict without overwriting the winner',
  { timeout: 20_000 },
  async (t) => {
    const { client, email, password, userId } = await createPaidAccount(
      t,
      'snapshot',
    );
    const secondClient = createClient(url, anonKey, { auth });
    const { error: secondSignInError } =
      await secondClient.auth.signInWithPassword({ email, password });
    assert.equal(
      secondSignInError,
      null,
      'ACCOUNT-097: a second local client signs in as the same account',
    );
    const revision = await createInitialRevision(client, userId);
    const writes = [
      { client, value: true },
      { client: secondClient, value: false },
    ];
    const results = await Promise.all(
      writes.map(({ client: writer, value }) =>
        writer
          .rpc('replace_account_snapshot', {
            p_snapshot: snapshotFor(userId, value),
            p_preserve_chats: true,
            p_expected_revision: revision,
          })
          .abortSignal(conflictTimeout()),
      ),
    );
    const successes = results
      .map((result, index) => ({ result, index }))
      .filter(({ result }) => !result.error);
    const conflicts = results
      .map((result, index) => ({ result, index }))
      .filter(({ result }) => result.error);
    assert.equal(
      successes.length,
      1,
      'ACCOUNT-097: exactly one writer commits the shared revision',
    );
    assert.equal(
      conflicts.length,
      1,
      'ACCOUNT-097: the competing stale writer is rejected',
    );
    assert.equal(
      conflicts[0].result.status,
      409,
      'ACCOUNT-097: snapshot conflict is HTTP 409',
    );
    assert.equal(
      conflicts[0].result.error.code,
      'PT409',
      'ACCOUNT-097: snapshot conflict uses non-retryable PT409',
    );

    const { data: savedSettings, error: readError } = await client
      .from('user_settings')
      .select('show_note_names')
      .eq('user_id', userId)
      .single();
    assert.equal(
      readError,
      null,
      'ACCOUNT-097: the winning account snapshot remains readable',
    );
    assert.equal(
      savedSettings.show_note_names,
      writes[successes[0].index].value,
      'ACCOUNT-097: the losing snapshot cannot overwrite the winner',
    );

    const legacyConflict = await client
      .rpc('replace_account_snapshot', {
        p_snapshot: snapshotFor(userId, !savedSettings.show_note_names),
        p_preserve_chats: false,
      })
      .abortSignal(conflictTimeout());
    assert.equal(
      legacyConflict.status,
      409,
      'ACCOUNT-097: legacy no-revision snapshot calls are HTTP 409',
    );
    assert.equal(
      legacyConflict.error?.code,
      'PT409',
      'ACCOUNT-097: legacy snapshot calls remain fail-closed with PT409',
    );
    const { data: afterLegacySettings, error: afterLegacyError } = await client
      .from('user_settings')
      .select('show_note_names')
      .eq('user_id', userId)
      .single();
    assert.equal(
      afterLegacyError,
      null,
      'ACCOUNT-097: legacy snapshot conflict preserves readable settings',
    );
    assert.equal(
      afterLegacySettings.show_note_names,
      savedSettings.show_note_names,
      'ACCOUNT-097: legacy snapshot conflict preserves the winning revision data',
    );
  },
);

void test(
  'ACCOUNT-097: stale chat revisions return PT409 and preserve saved chats',
  { timeout: 20_000 },
  async (t) => {
    const { client, userId } = await createPaidAccount(t, 'chats');
    const staleRevision = await createInitialRevision(client, userId);
    const conversationId = randomUUID();
    const messageId = randomUUID();
    const timestamp = new Date().toISOString();
    const savedChats = {
      conversations: [
        {
          user_id: userId,
          id: conversationId,
          name: 'Saved chat',
          created_at: timestamp,
          updated_at: timestamp,
        },
      ],
      messages: [
        {
          user_id: userId,
          id: messageId,
          conversation_id: conversationId,
          sequence_number: 0,
          role: 'user',
          payload: { content: 'Keep this message' },
          created_at: timestamp,
          updated_at: timestamp,
        },
      ],
    };
    const saveResult = await client.rpc('replace_account_chats', {
      p_snapshot: savedChats,
      p_expected_revision: staleRevision,
    });
    assert.equal(
      saveResult.error,
      null,
      'ACCOUNT-097: chat data saves with the current revision',
    );

    const { data: beforeSettings, error: beforeError } = await client
      .from('user_settings')
      .select('updated_at')
      .eq('user_id', userId)
      .single();
    assert.equal(
      beforeError,
      null,
      'ACCOUNT-097: the current revision is readable before the stale write',
    );
    const conflict = await client
      .rpc('replace_account_chats', {
        p_snapshot: { conversations: [], messages: [] },
        p_expected_revision: staleRevision,
      })
      .abortSignal(conflictTimeout());
    assert.equal(
      conflict.status,
      409,
      'ACCOUNT-097: stale chat conflict is HTTP 409',
    );
    assert.equal(
      conflict.error?.code,
      'PT409',
      'ACCOUNT-097: stale chat conflict uses non-retryable PT409',
    );

    const { data: afterSettings, error: afterError } = await client
      .from('user_settings')
      .select('updated_at')
      .eq('user_id', userId)
      .single();
    assert.equal(
      afterError,
      null,
      'ACCOUNT-097: revision remains readable after the rejected write',
    );
    assert.equal(
      afterSettings.updated_at,
      beforeSettings.updated_at,
      'ACCOUNT-097: stale chat conflict does not advance the revision',
    );
    const { data: conversations, error: conversationsError } = await client
      .from('conversations')
      .select('id,name')
      .eq('user_id', userId);
    assert.equal(
      conversationsError,
      null,
      'ACCOUNT-097: saved conversations remain readable',
    );
    assert.deepEqual(
      conversations,
      [{ id: conversationId, name: 'Saved chat' }],
      'ACCOUNT-097: stale chat conflict preserves existing conversations',
    );
    const { data: messages, error: messagesError } = await client
      .from('messages')
      .select('id,payload')
      .eq('user_id', userId);
    assert.equal(
      messagesError,
      null,
      'ACCOUNT-097: saved messages remain readable',
    );
    assert.deepEqual(
      messages,
      [{ id: messageId, payload: { content: 'Keep this message' } }],
      'ACCOUNT-097: stale chat conflict preserves existing messages',
    );

    const legacyConflict = await client
      .rpc('replace_account_chats', {
        p_snapshot: { conversations: [], messages: [] },
      })
      .abortSignal(conflictTimeout());
    assert.equal(
      legacyConflict.status,
      409,
      'ACCOUNT-097: legacy no-revision chat calls are HTTP 409',
    );
    assert.equal(
      legacyConflict.error?.code,
      'PT409',
      'ACCOUNT-097: legacy chat calls remain fail-closed with PT409',
    );
    const [
      { data: legacySettings, error: legacySettingsError },
      { data: legacyConversations, error: legacyConversationsError },
      { data: legacyMessages, error: legacyMessagesError },
    ] = await Promise.all([
      client
        .from('user_settings')
        .select('updated_at')
        .eq('user_id', userId)
        .single(),
      client.from('conversations').select('id,name').eq('user_id', userId),
      client.from('messages').select('id,payload').eq('user_id', userId),
    ]);
    assert.equal(
      legacySettingsError,
      null,
      'ACCOUNT-097: legacy conflict leaves a readable revision',
    );
    assert.equal(
      legacySettings.updated_at,
      beforeSettings.updated_at,
      'ACCOUNT-097: legacy conflict does not advance the revision',
    );
    assert.equal(
      legacyConversationsError,
      null,
      'ACCOUNT-097: legacy conflict leaves conversations readable',
    );
    assert.deepEqual(
      legacyConversations,
      [{ id: conversationId, name: 'Saved chat' }],
      'ACCOUNT-097: legacy conflict preserves conversations',
    );
    assert.equal(
      legacyMessagesError,
      null,
      'ACCOUNT-097: legacy conflict leaves messages readable',
    );
    assert.deepEqual(
      legacyMessages,
      [{ id: messageId, payload: { content: 'Keep this message' } }],
      'ACCOUNT-097: legacy conflict preserves messages',
    );
  },
);
