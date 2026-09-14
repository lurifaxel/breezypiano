create table if not exists public.account_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.account_data enable row level security;

create policy "Users can read their own account data"
  on public.account_data for select
  using (auth.uid() = user_id);

create policy "Users can insert their own account data"
  on public.account_data for insert
  with check (auth.uid() = user_id);

create policy "Users can update their own account data"
  on public.account_data for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
