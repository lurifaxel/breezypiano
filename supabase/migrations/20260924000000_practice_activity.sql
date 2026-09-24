create table if not exists public.practice_activity_events (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  occurred_at timestamptz not null,
  kind text not null,
  song_id text,
  attempt_id text,
  event jsonb not null,
  primary key (user_id, id)
);

create index if not exists practice_activity_user_time_idx
  on public.practice_activity_events (user_id, occurred_at, id);
create index if not exists practice_activity_song_time_idx
  on public.practice_activity_events (user_id, song_id, occurred_at, id);
create index if not exists practice_activity_attempt_time_idx
  on public.practice_activity_events (user_id, attempt_id, occurred_at, id);

alter table public.practice_activity_events enable row level security;

create policy "Users can read their own practice activity"
  on public.practice_activity_events for select
  using (auth.uid() = user_id);

create policy "Users can append their own practice activity"
  on public.practice_activity_events for insert
  with check (auth.uid() = user_id);
