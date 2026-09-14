import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';

export type AccountRow = {
  user_id: string;
  data: Record<string, unknown>;
  updated_at: string;
};

let client: SupabaseClient | null | undefined;

export const getSupabase = () => {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  client = url && key ? createClient(url, key) : null;
  return client;
};

export const accountUser = (user: User | null) => user ? { id: user.id, email: user.email ?? null } : null;
