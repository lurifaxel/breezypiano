-- Expected revision conflicts are application conflicts, not serialization failures.
-- PostgREST 14 retries SQLSTATE 40001; PT409 maps these conflicts to HTTP 409.
-- Legacy no-revision RPC overloads remain fail-closed; never rebase them silently.
create or replace function public.replace_account_snapshot(
  p_snapshot jsonb,
  p_preserve_chats boolean,
  p_expected_revision timestamptz
)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_revision timestamptz;
  next_revision timestamptz;
  settings_exist boolean;
begin
  -- Lock the account before checking; SELECT FOR UPDATE cannot lock an absent row.
  perform pg_advisory_xact_lock(
    hashtextextended('breezypiano-account-sync:' || auth.uid()::text, 0)
  );
  select updated_at into current_revision
  from public.user_settings where user_id = auth.uid() for update;
  settings_exist := found;
  if (settings_exist and current_revision is distinct from p_expected_revision)
    or (not settings_exist and p_expected_revision is not null) then
    raise sqlstate 'PT409' using message = 'Account snapshot changed on another device';
  end if;

  -- Require the revision anchor before deleting any account rows.
  if jsonb_typeof(p_snapshot->'userSettings') is distinct from 'array' then
    raise sqlstate 'PT400' using message = 'Account snapshot must contain exactly one settings row for the signed-in user';
  end if;
  if jsonb_array_length(p_snapshot->'userSettings') <> 1
    or auth.uid() is null
    or (p_snapshot->'userSettings'->0->>'user_id') is distinct from auth.uid()::text then
    raise sqlstate 'PT400' using message = 'Account snapshot must contain exactly one settings row for the signed-in user';
  end if;

  next_revision := clock_timestamp();
  if current_revision is not null then
    next_revision := greatest(
      next_revision,
      current_revision + interval '1 millisecond'
    );
  end if;

  if not p_preserve_chats then
    delete from public.messages where user_id = auth.uid();
    delete from public.conversations where user_id = auth.uid();
  end if;
  delete from public.song_group_members where user_id = auth.uid();
  delete from public.song_groups where user_id = auth.uid();
  delete from public.practice_results where user_id = auth.uid();
  delete from public.pinned_chords where user_id = auth.uid();
  delete from public.ai_memories where user_id = auth.uid();
  delete from public.songs where user_id = auth.uid();
  delete from public.user_settings where user_id = auth.uid();

  insert into public.user_settings (user_id, show_note_names, play_midi_sounds, play_speaker_through_midi, lenient_midi_matching, verbose_guide_logging, ai_voice_enabled, ai_transcription_enabled, ai_realtime_enabled, ai_auto_send_enabled, pinned_chord_voicings, updated_at)
    select user_id, coalesce(show_note_names, false), coalesce(play_midi_sounds, false), coalesce(play_speaker_through_midi, false), coalesce(lenient_midi_matching, false), coalesce(verbose_guide_logging, true), coalesce(ai_voice_enabled, false), coalesce(ai_transcription_enabled, false), coalesce(ai_realtime_enabled, false), coalesce(ai_auto_send_enabled, false), coalesce(pinned_chord_voicings, '{}'::jsonb), next_revision from jsonb_populate_recordset(null::public.user_settings, coalesce(p_snapshot->'userSettings', '[]'::jsonb));
  insert into public.songs (user_id, id, title, artist, transpose_offset, bpm, song_key, score, spotify_track_url, position)
    select user_id, id, title, artist, transpose_offset, bpm, song_key, score, spotify_track_url, coalesce(position, 0) from jsonb_populate_recordset(null::public.songs, coalesce(p_snapshot->'songs', '[]'::jsonb));
  insert into public.song_groups (user_id, id, name)
    select user_id, id, name from jsonb_populate_recordset(null::public.song_groups, coalesce(p_snapshot->'songGroups', '[]'::jsonb));
  insert into public.song_group_members (user_id, group_id, song_id, position)
    select user_id, group_id, song_id, position from jsonb_populate_recordset(null::public.song_group_members, coalesce(p_snapshot->'songGroupMembers', '[]'::jsonb));
  insert into public.pinned_chords (user_id, chord_name)
    select user_id, chord_name from jsonb_populate_recordset(null::public.pinned_chords, coalesce(p_snapshot->'pinnedChords', '[]'::jsonb));
  insert into public.practice_results (user_id, id, song_id, section_id, target_chord, played_notes, matched, recorded_at, timing_offset_ms, timing_source)
    select user_id, id, song_id, section_id, target_chord, played_notes, matched, recorded_at, timing_offset_ms, timing_source from jsonb_populate_recordset(null::public.practice_results, coalesce(p_snapshot->'practiceResults', '[]'::jsonb));
  if not p_preserve_chats then
    insert into public.conversations (user_id, id, name, created_at, updated_at)
      select user_id, id, name, created_at, updated_at from jsonb_populate_recordset(null::public.conversations, coalesce(p_snapshot->'conversations', '[]'::jsonb));
    insert into public.messages (user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at)
      select user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at from jsonb_populate_recordset(null::public.messages, coalesce(p_snapshot->'messages', '[]'::jsonb));
  end if;
  insert into public.ai_memories (user_id, id, category, content, created_at, updated_at)
    select user_id, id, category, content, created_at, updated_at from jsonb_populate_recordset(null::public.ai_memories, coalesce(p_snapshot->'memories', '[]'::jsonb));
  return next_revision;
end;
$$;

revoke execute on function public.replace_account_snapshot(jsonb, boolean, timestamptz) from public, anon;
grant execute on function public.replace_account_snapshot(jsonb, boolean, timestamptz) to authenticated, service_role;

-- Keep the legacy overload on the same validation and lock path; it supplies no revision,
-- so updates to an existing account continue to fail closed instead of silently rebasing.
create or replace function public.replace_account_snapshot(
  p_snapshot jsonb,
  p_preserve_chats boolean default false
)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform public.replace_account_snapshot(p_snapshot, p_preserve_chats, null);
end;
$$;

revoke execute on function public.replace_account_snapshot(jsonb, boolean) from public, anon;
grant execute on function public.replace_account_snapshot(jsonb, boolean) to authenticated, service_role;

create or replace function public.replace_account_chats(p_snapshot jsonb, p_expected_revision timestamptz)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_revision timestamptz;
  next_revision timestamptz;
  inserted_user_id uuid;
  created_settings boolean;
begin
  -- Use the same lock as snapshot saves to serialize all account revision writers.
  perform pg_advisory_xact_lock(
    hashtextextended('breezypiano-account-sync:' || auth.uid()::text, 0)
  );
  insert into public.user_settings (user_id)
  values (auth.uid())
  on conflict (user_id) do nothing
  returning user_id into inserted_user_id;
  created_settings := found;

  select updated_at into current_revision
  from public.user_settings where user_id = auth.uid() for update;
  if (created_settings and p_expected_revision is not null)
    or (not created_settings and current_revision is distinct from p_expected_revision) then
    raise sqlstate 'PT409' using message = 'Account data changed on another device';
  end if;

  delete from public.messages where user_id = auth.uid();
  delete from public.conversations where user_id = auth.uid();
  insert into public.conversations (user_id, id, name, created_at, updated_at)
    select user_id, id, name, created_at, updated_at from jsonb_populate_recordset(null::public.conversations, coalesce(p_snapshot->'conversations', '[]'::jsonb));
  insert into public.messages (user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at)
    select user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at from jsonb_populate_recordset(null::public.messages, coalesce(p_snapshot->'messages', '[]'::jsonb));
  update public.user_settings
  set updated_at = case
    when current_revision is null then clock_timestamp()
    else greatest(clock_timestamp(), current_revision + interval '1 millisecond')
  end
  where user_id = auth.uid()
  returning updated_at into next_revision;
  return next_revision;
end;
$$;

revoke execute on function public.replace_account_chats(jsonb, timestamptz) from public, anon;
grant execute on function public.replace_account_chats(jsonb, timestamptz) to authenticated, service_role;
