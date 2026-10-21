alter table public.songs drop constraint if exists songs_user_id_id_key;
alter table public.song_groups drop constraint if exists song_groups_user_id_id_key;
alter table public.practice_results drop constraint if exists practice_results_user_id_id_key;
alter table public.conversations drop constraint if exists conversations_user_id_id_key;
alter table public.ai_memories drop constraint if exists ai_memories_user_id_id_key;

drop function public.replace_account_snapshot(jsonb, boolean);

create function public.replace_account_snapshot(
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
  next_revision timestamptz := clock_timestamp();
  settings_exist boolean;
begin
  select updated_at into current_revision
  from public.user_settings where user_id = auth.uid() for update;
  settings_exist := found;
  if (settings_exist and current_revision is distinct from p_expected_revision)
    or (not settings_exist and p_expected_revision is not null) then
    raise exception 'Account snapshot changed on another device' using errcode = '40001';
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
  insert into public.songs (user_id, id, title, artist, transpose_offset, bpm, song_key, score, spotify_track_url)
    select user_id, id, title, artist, transpose_offset, bpm, song_key, score, spotify_track_url from jsonb_populate_recordset(null::public.songs, coalesce(p_snapshot->'songs', '[]'::jsonb));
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

create function public.practice_activity_all_time_summary()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'eventCount', (select count(*) from public.practice_activity_events where user_id = auth.uid()),
    'performedNoteCount', (select count(*) from public.practice_activity_events where user_id = auth.uid() and kind = 'note_on' and event ? 'noteId' and event ? 'pitch'),
    'songs', coalesce((
      select jsonb_agg(jsonb_build_object('id', song_id, 'title', title))
      from (
        select song_id, coalesce(max(event->>'songTitle'), song_id) as title
        from public.practice_activity_events
        where user_id = auth.uid() and song_id is not null
        group by song_id
      ) songs
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.practice_activity_all_time_summary() from public, anon;
grant execute on function public.practice_activity_all_time_summary() to authenticated;
