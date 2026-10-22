drop function public.replace_account_chats(jsonb);

create function public.replace_account_chats(p_snapshot jsonb)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  next_revision timestamptz;
begin
  delete from public.messages where user_id = auth.uid();
  delete from public.conversations where user_id = auth.uid();
  insert into public.conversations (user_id, id, name, created_at, updated_at)
    select user_id, id, name, created_at, updated_at from jsonb_populate_recordset(null::public.conversations, coalesce(p_snapshot->'conversations', '[]'::jsonb));
  insert into public.messages (user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at)
    select user_id, id, conversation_id, sequence_number, role, payload, created_at, updated_at from jsonb_populate_recordset(null::public.messages, coalesce(p_snapshot->'messages', '[]'::jsonb));
  update public.user_settings set updated_at = clock_timestamp() where user_id = auth.uid() returning updated_at into next_revision;
  return next_revision;
end;
$$;

revoke execute on function public.replace_account_chats(jsonb) from public, anon;
grant execute on function public.replace_account_chats(jsonb) to authenticated, service_role;
