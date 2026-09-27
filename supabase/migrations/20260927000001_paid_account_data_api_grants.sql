-- Paid account reads and security-invoker replacement RPCs use these tables.
-- Row-level policies continue to restrict access to the authenticated owner.
grant select, insert, update, delete on
  public.user_settings,
  public.songs,
  public.song_groups,
  public.song_group_members,
  public.pinned_chords,
  public.practice_results,
  public.conversations,
  public.messages,
  public.ai_memories
  to authenticated;
