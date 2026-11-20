create or replace function public.replace_account_chats(p_snapshot jsonb, p_expected_revision timestamptz)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
begin
  return public.replace_account_chats(p_snapshot, p_expected_revision, null);
end;
$$;
