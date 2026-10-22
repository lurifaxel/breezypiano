drop function public.replace_account_chats(jsonb, timestamptz);

create function public.replace_account_chats(p_snapshot jsonb, p_expected_revision timestamptz)
returns timestamptz
language plpgsql
security invoker
set search_path = public
as $$
declare
  current_revision timestamptz;
  next_revision timestamptz;
  inserted_user_id uuid;
  created_settings boolean;
begin
  insert into public.user_settings (user_id)
  values (auth.uid())
  on conflict (user_id) do nothing
  returning user_id into inserted_user_id;
  created_settings := found;

  select updated_at into current_revision
  from public.user_settings where user_id = auth.uid() for update;
  if (created_settings and p_expected_revision is not null)
    or (not created_settings and current_revision is distinct from p_expected_revision) then
    raise exception 'Account data changed on another device' using errcode = '40001';
  end if;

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

revoke execute on function public.replace_account_chats(jsonb, timestamptz) from public, anon;
grant execute on function public.replace_account_chats(jsonb, timestamptz) to authenticated, service_role;
