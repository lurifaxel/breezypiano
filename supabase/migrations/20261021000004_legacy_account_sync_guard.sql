create function public.replace_account_snapshot(p_snapshot jsonb, p_preserve_chats boolean default false)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  perform public.replace_account_snapshot(p_snapshot, p_preserve_chats, null);
end;
$$;

create function public.replace_account_chats(p_snapshot jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
begin
  return public.replace_account_chats(p_snapshot, null);
end;
$$;

revoke execute on function public.replace_account_snapshot(jsonb, boolean) from public, anon;
grant execute on function public.replace_account_snapshot(jsonb, boolean) to authenticated, service_role;
revoke execute on function public.replace_account_chats(jsonb) from public, anon;
grant execute on function public.replace_account_chats(jsonb) to authenticated, service_role;
