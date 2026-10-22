create or replace function public.practice_activity_all_time_summary(p_through timestamptz)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'eventCount', (select count(*) from public.practice_activity_events where user_id = auth.uid() and occurred_at <= p_through),
    'performedNoteCount', (select count(*) from public.practice_activity_events where user_id = auth.uid() and occurred_at <= p_through and kind = 'note_on' and event ? 'noteId' and event ? 'pitch'),
    'songs', coalesce((
      select jsonb_agg(jsonb_build_object('id', song_id, 'title', coalesce(title, song_id)))
      from (
        select song_ids.song_id, latest_titles.title
        from (
          select distinct song_id
          from public.practice_activity_events
          where user_id = auth.uid() and occurred_at <= p_through and song_id is not null
        ) song_ids
        left join lateral (
          select event->>'songTitle' as title
          from public.practice_activity_events
          where user_id = auth.uid() and occurred_at <= p_through
            and song_id = song_ids.song_id and nullif(event->>'songTitle', '') is not null
          order by occurred_at desc, id desc
          limit 1
        ) latest_titles on true
      ) songs
    ), '[]'::jsonb)
  );
$$;

revoke execute on function public.practice_activity_all_time_summary(timestamptz) from public, anon;
grant execute on function public.practice_activity_all_time_summary(timestamptz) to authenticated;
