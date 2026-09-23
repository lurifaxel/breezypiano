import { getSupabase } from './supabase';

export type SpotifyRequest = (path: string, init?: RequestInit) => Promise<Record<string, unknown>>;

export const spotifyRequest: SpotifyRequest = async (path, init = {}) => {
  const supabase = getSupabase();
  const { data } = await supabase?.auth.getSession() ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (!token) throw new Error('Sign in to use Spotify playback.');
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${token}`);
  if (init.body) headers.set('content-type', 'application/json');
  const response = await fetch(path, { ...init, headers });
  const result = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : 'Spotify playback is temporarily unavailable.');
  return result;
};
