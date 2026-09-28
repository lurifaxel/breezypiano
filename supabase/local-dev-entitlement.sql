-- Worktree-local only. Never apply this file to a linked or production database.
do $local_seed$
begin
  execute $function_ddl$
    create or replace function public.grant_local_pianista_entitlement()
    returns trigger
    language plpgsql
    security definer
    set search_path = ''
    as $function_body$
    begin
      if lower(coalesce(new.email, '')) = 'axel.norell@gmail.com' then
        insert into public.account_entitlements (user_id, tier)
        values (new.id, 'pianista')
        on conflict (user_id) do nothing;
      end if;
      return new;
    end;
    $function_body$
  $function_ddl$;

  execute 'drop trigger if exists grant_local_pianista_entitlement on auth.users';
  execute $trigger_ddl$
    create trigger grant_local_pianista_entitlement
    after insert on auth.users
    for each row execute function public.grant_local_pianista_entitlement()
  $trigger_ddl$;

  insert into public.account_entitlements (user_id, tier)
  select id, 'pianista'
  from auth.users
  where lower(email) = 'axel.norell@gmail.com'
  on conflict (user_id) do nothing;
end;
$local_seed$;
