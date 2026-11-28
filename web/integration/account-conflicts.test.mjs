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

const snapshotWithPins = (userId, showNoteNames, chordNames) => ({
  ...snapshotFor(userId, showNoteNames),
  pinnedChords: chordNames.map((chord_name) => ({
    user_id: userId,
    chord_name,
  })),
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

void test(
  'ACCOUNT-099: invalid settings anchors are rejected before deleting existing account data',
  { timeout: 20_000 },
  async (t) => {
    const { client, userId } = await createPaidAccount(
      t,
      'invalid-existing-anchor',
    );
    const initial = await client.rpc('replace_account_snapshot', {
      p_snapshot: snapshotWithPins(userId, true, ['Cmaj7']),
      p_preserve_chats: false,
      p_expected_revision: null,
    });
    assert.equal(
      initial.error,
      null,
      'ACCOUNT-099: valid initial snapshot saves',
    );

    const readState = async () => {
      const [settings, pins] = await Promise.all([
        client
          .from('user_settings')
          .select('updated_at,show_note_names')
          .eq('user_id', userId)
          .single(),
        client.from('pinned_chords').select('chord_name').eq('user_id', userId),
      ]);
      assert.equal(
        settings.error,
        null,
        'ACCOUNT-099: settings remain readable',
      );
      assert.equal(
        pins.error,
        null,
        'ACCOUNT-099: pinned chords remain readable',
      );
      return { settings: settings.data, pins: pins.data };
    };
    const baseline = await readState();
    assert.equal(
      baseline.settings.show_note_names,
      true,
      'ACCOUNT-099: initial snapshot settings are stored',
    );
    assert.deepEqual(
      baseline.pins,
      [{ chord_name: 'Cmaj7' }],
      'ACCOUNT-099: initial snapshot pinned chord is stored',
    );
    const baseSettings = snapshotFor(userId, false).userSettings[0];
    const missing = snapshotWithPins(userId, false, ['Ignored missing']);
    delete missing.userSettings;
    const empty = snapshotWithPins(userId, false, ['Ignored empty']);
    empty.userSettings = [];
    const duplicate = snapshotWithPins(userId, false, ['Ignored duplicate']);
    duplicate.userSettings = [
      baseSettings,
      { ...baseSettings, show_note_names: true },
    ];
    const foreign = snapshotWithPins(userId, false, ['Ignored foreign']);
    foreign.userSettings = [{ user_id: randomUUID(), show_note_names: false }];

    for (const { label, snapshot } of [
      { label: 'missing', snapshot: missing },
      { label: 'empty', snapshot: empty },
      { label: 'duplicate', snapshot: duplicate },
      { label: 'foreign-user', snapshot: foreign },
    ]) {
      const result = await client
        .rpc('replace_account_snapshot', {
          p_snapshot: snapshot,
          p_preserve_chats: false,
          p_expected_revision: baseline.settings.updated_at,
        })
        .abortSignal(conflictTimeout());
      assert.equal(
        result.status,
        400,
        `ACCOUNT-099: ${label} settings anchor is HTTP 400`,
      );
      assert.equal(
        result.error?.code,
        'PT400',
        `ACCOUNT-099: ${label} settings anchor is rejected`,
      );
      assert.deepEqual(
        await readState(),
        baseline,
        `ACCOUNT-099: ${label} settings anchor cannot delete or replace stored data`,
      );
    }
  },
);

void test(
  'ACCOUNT-099: missing or empty first-write settings anchors cannot leave unversioned data',
  { timeout: 20_000 },
  async (t) => {
    const { client, userId } = await createPaidAccount(
      t,
      'invalid-first-anchor',
    );
    const readState = async () => {
      const [settings, pins] = await Promise.all([
        client
          .from('user_settings')
          .select('user_id')
          .eq('user_id', userId)
          .maybeSingle(),
        client.from('pinned_chords').select('chord_name').eq('user_id', userId),
      ]);
      assert.equal(
        settings.error,
        null,
        'ACCOUNT-099: first-write settings lookup succeeds',
      );
      assert.equal(
        pins.error,
        null,
        'ACCOUNT-099: first-write pin lookup succeeds',
      );
      return { settings: settings.data, pins: pins.data };
    };
    const missing = snapshotWithPins(userId, true, ['Unversioned missing']);
    delete missing.userSettings;
    const missingResult = await client
      .rpc('replace_account_snapshot', {
        p_snapshot: missing,
        p_preserve_chats: false,
        p_expected_revision: null,
      })
      .abortSignal(conflictTimeout());
    const afterMissing = await readState();

    const empty = snapshotWithPins(userId, true, ['Unversioned empty']);
    empty.userSettings = [];
    const emptyResult = await client
      .rpc('replace_account_snapshot', {
        p_snapshot: empty,
        p_preserve_chats: false,
        p_expected_revision: null,
      })
      .abortSignal(conflictTimeout());
    const afterEmpty = await readState();

    const legacyMissing = snapshotWithPins(userId, true, [
      'Unversioned legacy',
    ]);
    delete legacyMissing.userSettings;
    const legacyResult = await client
      .rpc('replace_account_snapshot', {
        p_snapshot: legacyMissing,
        p_preserve_chats: false,
      })
      .abortSignal(conflictTimeout());
    const afterLegacy = await readState();

    const valid = await client.rpc('replace_account_snapshot', {
      p_snapshot: snapshotWithPins(userId, true, ['Valid first write']),
      p_preserve_chats: false,
      p_expected_revision: null,
    });
    const finalState = await readState();

    assert.equal(
      missingResult.status,
      400,
      'ACCOUNT-099: missing settings is HTTP 400',
    );
    assert.equal(
      missingResult.error?.code,
      'PT400',
      'ACCOUNT-099: missing settings is rejected',
    );
    assert.deepEqual(
      afterMissing,
      { settings: null, pins: [] },
      'ACCOUNT-099: missing settings writes nothing',
    );
    assert.equal(
      emptyResult.status,
      400,
      'ACCOUNT-099: empty settings is HTTP 400',
    );
    assert.equal(
      emptyResult.error?.code,
      'PT400',
      'ACCOUNT-099: empty settings is rejected',
    );
    assert.deepEqual(
      afterEmpty,
      { settings: null, pins: [] },
      'ACCOUNT-099: empty settings writes nothing',
    );
    assert.equal(
      legacyResult.status,
      400,
      'ACCOUNT-099: legacy missing settings is HTTP 400',
    );
    assert.equal(
      legacyResult.error?.code,
      'PT400',
      'ACCOUNT-099: legacy wrapper validates settings anchors',
    );
    assert.deepEqual(
      afterLegacy,
      { settings: null, pins: [] },
      'ACCOUNT-099: legacy invalid snapshot writes nothing',
    );
    assert.equal(
      valid.error,
      null,
      'ACCOUNT-099: a valid null-revision first write still succeeds',
    );
    assert.ok(
      finalState.settings?.user_id === userId,
      'ACCOUNT-099: valid first write creates its revision row',
    );
    assert.deepEqual(finalState.pins, [{ chord_name: 'Valid first write' }]);
  },
);

void test(
  'ACCOUNT-100: rejected first chat writes do not leave a phantom revision row',
  { timeout: 20_000 },
  async (t) => {
    const { client, userId } = await createPaidAccount(
      t,
      'first-chat-rollback',
    );
    const readSettings = async () => {
      const { data, error } = await client
        .from('user_settings')
        .select('user_id')
        .eq('user_id', userId)
        .maybeSingle();
      assert.equal(error, null, 'ACCOUNT-100: revision lookup succeeds');
      return data;
    };

    const staleFirstWrite = await client
      .rpc('replace_account_chats', {
        p_snapshot: { conversations: [], messages: [] },
        p_expected_revision: '2000-01-01T00:00:00.000Z',
      })
      .abortSignal(conflictTimeout());
    assert.equal(
      staleFirstWrite.status,
      409,
      'ACCOUNT-100: stale initial revision is HTTP 409',
    );
    assert.equal(
      staleFirstWrite.error?.code,
      'PT409',
      'ACCOUNT-100: stale initial revision is PT409',
    );
    assert.equal(
      await readSettings(),
      null,
      'ACCOUNT-100: rejected stale first write rolls back its anchor',
    );

    const malformedFirstWrite = await client
      .rpc('replace_account_chats', {
        p_snapshot: { conversations: { not: 'an array' }, messages: [] },
        p_expected_revision: null,
      })
      .abortSignal(conflictTimeout());
    assert.ok(
      malformedFirstWrite.error,
      'ACCOUNT-100: malformed first chat snapshot fails',
    );
    assert.ok(
      malformedFirstWrite.status >= 400,
      'ACCOUNT-100: malformed snapshot is an HTTP error',
    );
    assert.equal(
      await readSettings(),
      null,
      'ACCOUNT-100: failed malformed write rolls back its anchor',
    );

    const validFirstWrite = await client.rpc('replace_account_chats', {
      p_snapshot: { conversations: [], messages: [] },
      p_expected_revision: null,
    });
    assert.equal(
      validFirstWrite.error,
      null,
      'ACCOUNT-100: valid null-revision chat save succeeds afterward',
    );
    const settingsAfterValidWrite = await readSettings();
    assert.equal(
      settingsAfterValidWrite?.user_id,
      userId,
      'ACCOUNT-100: valid first chat save creates the revision row',
    );
  },
);
