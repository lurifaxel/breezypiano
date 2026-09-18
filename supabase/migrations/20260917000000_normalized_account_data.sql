create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_note_names boolean not null default false,
  play_midi_sounds boolean not null default false,
  play_speaker_through_midi boolean not null default false,
  lenient_midi_matching boolean not null default false,
  verbose_guide_logging boolean not null default true,
  ai_voice_enabled boolean not null default false,
  ai_transcription_enabled boolean not null default false,
  ai_realtime_enabled boolean not null default false,
  ai_auto_send_enabled boolean not null default false,
  selected_midi_input_id text not null default '',
  selected_midi_output_id text not null default '',
  sidebar_collapsed boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.account_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  tier text not null default 'pianista' check (tier in ('pianista', 'virtuoso')),
  managed_ai_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.songs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  title text not null,
  artist text not null,
  transpose_offset integer not null default 0,
  bpm integer not null default 100 check (bpm between 40 and 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id),
  unique (user_id, id)
);

create table public.song_groups (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  primary key (user_id, id),
  unique (user_id, id)
);

create table public.song_group_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id text not null,
  song_id text not null,
  position integer not null check (position >= 0),
  primary key (user_id, group_id, song_id),
  foreign key (user_id, group_id) references public.song_groups(user_id, id) on delete cascade,
  foreign key (user_id, song_id) references public.songs(user_id, id) on delete cascade
);

create table public.song_sections (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  song_id text not null,
  position integer not null check (position >= 0),
  name text not null,
  lyrics text not null default '',
  repeats integer not null default 1 check (repeats > 0),
  primary key (user_id, id),
  foreign key (user_id, song_id) references public.songs(user_id, id) on delete cascade,
  unique (user_id, id)
);

create table public.section_chords (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  section_id text not null,
  position integer not null check (position >= 0),
  name text not null,
  repeats integer not null default 1 check (repeats > 0),
  mode text not null default 'chord' check (mode in ('chord', 'sequence')),
  voicing integer[] not null default '{}',
  primary key (user_id, id),
  foreign key (user_id, section_id) references public.song_sections(user_id, id) on delete cascade,
  unique (user_id, id)
);

create table public.section_lyric_chords (
  user_id uuid not null references auth.users(id) on delete cascade,
  id bigint generated always as identity primary key,
  section_id text not null,
  text_index integer not null check (text_index >= 0),
  chord text not null,
  foreign key (user_id, section_id) references public.song_sections(user_id, id) on delete cascade,
  unique (user_id, section_id, text_index, chord)
);

create table public.section_chord_groups (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  section_id text not null,
  hand text not null check (hand in ('left', 'right')),
  primary key (user_id, id),
  foreign key (user_id, section_id) references public.song_sections(user_id, id) on delete cascade,
  unique (user_id, id)
);

create table public.section_chord_group_members (
  user_id uuid not null references auth.users(id) on delete cascade,
  group_id text not null,
  chord_id text not null,
  position integer not null check (position >= 0),
  primary key (user_id, group_id, chord_id),
  foreign key (user_id, group_id) references public.section_chord_groups(user_id, id) on delete cascade,
  foreign key (user_id, chord_id) references public.section_chords(user_id, id) on delete cascade
);

create table public.section_sequences (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  chord_id text not null,
  position integer not null check (position >= 0),
  primary key (user_id, id),
  foreign key (user_id, chord_id) references public.section_chords(user_id, id) on delete cascade,
  unique (user_id, id)
);

create table public.section_sequence_notes (
  user_id uuid not null references auth.users(id) on delete cascade,
  sequence_id text not null,
  position integer not null check (position >= 0),
  midi_note integer not null check (midi_note between 0 and 127),
  relative_start_ms integer not null check (relative_start_ms >= 0),
  duration_ms integer not null check (duration_ms > 0),
  primary key (user_id, sequence_id, position),
  foreign key (user_id, sequence_id) references public.section_sequences(user_id, id) on delete cascade
);

create table public.pinned_chords (
  user_id uuid not null references auth.users(id) on delete cascade,
  chord_name text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, chord_name)
);

create table public.practice_runs (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  primary key (user_id, id),
  unique (user_id, id)
);

create table public.practice_results (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  run_id text,
  song_id text,
  section_id text,
  target_chord text not null,
  played_notes integer[] not null default '{}',
  matched boolean not null,
  recorded_at timestamptz not null,
  timing_offset_ms integer,
  timing_source text check (timing_source in ('midi', 'microphone')),
  primary key (user_id, id),
  unique (user_id, id)
);

create table public.conversations (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id),
  unique (user_id, id)
);

create table public.messages (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  conversation_id text not null,
  sequence_number integer not null check (sequence_number >= 0),
  role text not null check (role in ('user', 'assistant', 'tool', 'system')),
  payload jsonb not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id),
  foreign key (user_id, conversation_id) references public.conversations(user_id, id) on delete cascade,
  unique (conversation_id, id),
  unique (user_id, conversation_id, sequence_number)
);

create table public.ai_memories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  category text not null check (category in ('preference', 'ability', 'goal')),
  content text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  primary key (user_id, id),
  unique (user_id, id)
);

create table if not exists public.ai_credit_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 100 check (balance >= 0),
  credit_period date not null default date_trunc('month', current_date)::date,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  amount integer not null,
  reason text not null,
  request_id text,
  created_at timestamptz not null default now()
);

create or replace function public.has_paid_entitlement(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.account_entitlements
    where user_id = target_user_id and tier in ('pianista', 'virtuoso')
  );
$$;

revoke execute on function public.has_paid_entitlement(uuid) from public, anon;
grant execute on function public.has_paid_entitlement(uuid) to authenticated, service_role;

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'user_settings', 'songs', 'song_groups', 'song_group_members', 'song_sections', 'section_chords',
    'section_lyric_chords', 'section_chord_groups', 'section_chord_group_members',
    'section_sequences', 'section_sequence_notes', 'pinned_chords', 'practice_runs',
    'practice_results', 'conversations', 'messages', 'ai_memories'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('drop policy if exists "Users own %1$s" on public.%1$s', table_name);
    execute format('create policy "Paid users own %1$s" on public.%1$s for all using (auth.uid() = user_id and public.has_paid_entitlement(auth.uid())) with check (auth.uid() = user_id and public.has_paid_entitlement(auth.uid()))', table_name);
  end loop;
end $$;

alter table public.account_entitlements enable row level security;
drop policy if exists "Users own account_entitlements" on public.account_entitlements;
create policy "Users can read their entitlement" on public.account_entitlements
  for select using (auth.uid() = user_id);

create or replace function public.replace_account_snapshot(p_snapshot jsonb, p_preserve_chats boolean default false)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if not p_preserve_chats then
    delete from public.messages where user_id = auth.uid();
    delete from public.conversations where user_id = auth.uid();
  end if;
  delete from public.section_sequence_notes where user_id = auth.uid();
  delete from public.section_sequences where user_id = auth.uid();
  delete from public.section_chord_group_members where user_id = auth.uid();
  delete from public.section_chord_groups where user_id = auth.uid();
  delete from public.section_lyric_chords where user_id = auth.uid();
  delete from public.section_chords where user_id = auth.uid();
  delete from public.song_sections where user_id = auth.uid();
  delete from public.song_group_members where user_id = auth.uid();
  delete from public.song_groups where user_id = auth.uid();
  delete from public.practice_results where user_id = auth.uid();
  delete from public.practice_runs where user_id = auth.uid();
  delete from public.pinned_chords where user_id = auth.uid();
  delete from public.ai_memories where user_id = auth.uid();
  delete from public.songs where user_id = auth.uid();
  delete from public.user_settings where user_id = auth.uid();

  insert into public.user_settings (user_id, show_note_names, play_midi_sounds, play_speaker_through_midi, lenient_midi_matching, verbose_guide_logging, ai_voice_enabled, ai_transcription_enabled, ai_realtime_enabled, ai_auto_send_enabled, selected_midi_input_id, selected_midi_output_id)
    select user_id, coalesce(show_note_names, false), coalesce(play_midi_sounds, false), coalesce(play_speaker_through_midi, false), coalesce(lenient_midi_matching, false), coalesce(verbose_guide_logging, true), coalesce(ai_voice_enabled, false), coalesce(ai_transcription_enabled, false), coalesce(ai_realtime_enabled, false), coalesce(ai_auto_send_enabled, false), coalesce(selected_midi_input_id, ''), coalesce(selected_midi_output_id, '') from jsonb_populate_recordset(null::public.user_settings, coalesce(p_snapshot->'userSettings', '[]'::jsonb));
  insert into public.songs (user_id, id, title, artist, transpose_offset, bpm)
    select user_id, id, title, artist, transpose_offset, bpm from jsonb_populate_recordset(null::public.songs, coalesce(p_snapshot->'songs', '[]'::jsonb));
  insert into public.song_groups (user_id, id, name)
    select user_id, id, name from jsonb_populate_recordset(null::public.song_groups, coalesce(p_snapshot->'songGroups', '[]'::jsonb));
  insert into public.song_group_members (user_id, group_id, song_id, position)
    select user_id, group_id, song_id, position from jsonb_populate_recordset(null::public.song_group_members, coalesce(p_snapshot->'songGroupMembers', '[]'::jsonb));
  insert into public.song_sections (user_id, id, song_id, position, name, lyrics, repeats)
    select user_id, id, song_id, position, name, lyrics, repeats from jsonb_populate_recordset(null::public.song_sections, coalesce(p_snapshot->'songSections', '[]'::jsonb));
  insert into public.section_chords (user_id, id, section_id, position, name, repeats, mode, voicing)
    select user_id, id, section_id, position, name, repeats, mode, voicing from jsonb_populate_recordset(null::public.section_chords, coalesce(p_snapshot->'sectionChords', '[]'::jsonb));
  insert into public.section_lyric_chords (user_id, section_id, text_index, chord)
    select user_id, section_id, text_index, chord from jsonb_populate_recordset(null::public.section_lyric_chords, coalesce(p_snapshot->'sectionLyricChords', '[]'::jsonb));
  insert into public.section_chord_groups (user_id, id, section_id, hand)
    select user_id, id, section_id, hand from jsonb_populate_recordset(null::public.section_chord_groups, coalesce(p_snapshot->'sectionChordGroups', '[]'::jsonb));
  insert into public.section_chord_group_members (user_id, group_id, chord_id, position)
    select user_id, group_id, chord_id, position from jsonb_populate_recordset(null::public.section_chord_group_members, coalesce(p_snapshot->'sectionChordGroupMembers', '[]'::jsonb));
  insert into public.section_sequences (user_id, id, chord_id, position)
    select user_id, id, chord_id, position from jsonb_populate_recordset(null::public.section_sequences, coalesce(p_snapshot->'sectionSequences', '[]'::jsonb));
  insert into public.section_sequence_notes (user_id, sequence_id, position, midi_note, relative_start_ms, duration_ms)
    select user_id, sequence_id, position, midi_note, relative_start_ms, duration_ms from jsonb_populate_recordset(null::public.section_sequence_notes, coalesce(p_snapshot->'sectionSequenceNotes', '[]'::jsonb));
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
end;
$$;

revoke execute on function public.replace_account_snapshot(jsonb, boolean) from public, anon;
grant execute on function public.replace_account_snapshot(jsonb, boolean) to authenticated, service_role;

create or replace function public.replace_account_chats(p_snapshot jsonb)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  delete from public.messages where user_id = auth.uid();
  delete from public.conversations where user_id = auth.uid();
  insert into public.conversations (user_id, id, name, created_at, updated_at)
    select user_id, id, name, created_at, updated_at from jsonb_populate_recordset(null::public.conversations, coalesce(p_snapshot->'conversations', '[]'::jsonb));
  insert into public.messages (user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at)
    select user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at from jsonb_populate_recordset(null::public.messages, coalesce(p_snapshot->'messages', '[]'::jsonb));
end;
$$;

revoke execute on function public.replace_account_chats(jsonb) from public, anon;
grant execute on function public.replace_account_chats(jsonb) to authenticated, service_role;

alter table public.ai_credit_accounts enable row level security;
alter table public.ai_credit_ledger enable row level security;
drop policy if exists "Users own ai_credit_accounts" on public.ai_credit_accounts;
drop policy if exists "Users own ai_credit_ledger" on public.ai_credit_ledger;
drop policy if exists "Users can read their own credit balance" on public.ai_credit_accounts;
drop policy if exists "Users can read their own credit ledger" on public.ai_credit_ledger;
create policy "Users can read their own credit balance" on public.ai_credit_accounts
  for select using (auth.uid() = user_id);
create policy "Users can read their own credit ledger" on public.ai_credit_ledger
  for select using (auth.uid() = user_id);

create or replace function public.consume_ai_credits(p_user_id uuid, p_monthly_credits integer, p_cost integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_balance integer;
  current_period date;
  period_start date := date_trunc('month', current_date)::date;
begin
  insert into public.ai_credit_accounts (user_id, balance, credit_period)
  values (p_user_id, p_monthly_credits, period_start)
  on conflict (user_id) do nothing;

  select balance, credit_period into current_balance, current_period
  from public.ai_credit_accounts where user_id = p_user_id for update;

  if current_period < period_start then
    current_balance := p_monthly_credits;
    update public.ai_credit_accounts
      set balance = current_balance, credit_period = period_start, updated_at = now()
      where user_id = p_user_id;
  end if;

  if current_balance < p_cost then return false; end if;
  update public.ai_credit_accounts
    set balance = balance - p_cost, updated_at = now()
    where user_id = p_user_id;
  insert into public.ai_credit_ledger (user_id, amount, reason)
    values (p_user_id, -p_cost, 'managed_ai_request');
  return true;
end;
$$;

revoke execute on function public.consume_ai_credits(uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_credits(uuid, integer, integer) to service_role;
