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

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'user_settings', 'account_entitlements', 'songs', 'song_groups', 'song_group_members', 'song_sections', 'section_chords',
    'section_lyric_chords', 'section_chord_groups', 'section_chord_group_members',
    'section_sequences', 'section_sequence_notes', 'pinned_chords', 'practice_runs',
    'practice_results', 'conversations', 'messages', 'ai_memories'
  ] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('create policy "Users own %1$s" on public.%1$s for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', table_name);
  end loop;
end $$;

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
