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

alter table public.ai_credit_accounts enable row level security;
alter table public.ai_credit_ledger enable row level security;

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
