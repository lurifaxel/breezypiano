create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  usage_date date not null default current_date,
  request_count integer not null default 0 check (request_count >= 0),
  primary key (user_id, usage_date)
);

alter table public.ai_usage enable row level security;

create or replace function public.consume_ai_usage(p_user_id uuid, p_daily_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  accepted boolean;
begin
  insert into public.ai_usage (user_id, usage_date, request_count)
  values (p_user_id, current_date, 1)
  on conflict (user_id, usage_date) do update
    set request_count = public.ai_usage.request_count + 1
    where public.ai_usage.request_count < p_daily_limit
  returning true into accepted;
  return coalesce(accepted, false);
end;
$$;

revoke execute on function public.consume_ai_usage(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_ai_usage(uuid, integer) to service_role;
