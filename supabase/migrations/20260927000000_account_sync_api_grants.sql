-- Keep authenticated account sync working when project-wide default API grants are disabled.
grant select on public.account_entitlements to authenticated;
grant select, insert on public.practice_activity_events to authenticated;
