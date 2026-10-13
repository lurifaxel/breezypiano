create table public.account_data_carryover (
  user_id uuid primary key references auth.users(id) on delete cascade,
  decision text not null check (decision in ('carry', 'skip')),
  completed_at timestamptz
);

insert into public.account_data_carryover (user_id, decision, completed_at)
select user_id, 'skip', now() from public.user_settings
on conflict (user_id) do nothing;

alter table public.account_data_carryover enable row level security;
create policy "Paid users manage their own carryover decision" on public.account_data_carryover
  for all using (auth.uid() = user_id and public.has_paid_entitlement(auth.uid()))
  with check (auth.uid() = user_id and public.has_paid_entitlement(auth.uid()));

grant select, insert, update on public.account_data_carryover to authenticated;
