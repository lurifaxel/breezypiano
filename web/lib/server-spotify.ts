import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { refreshSpotifyToken } from './spotify-auth.ts';
import { SpotifyPlaybackError } from './spotify-playback.ts';
import { decryptSpotifyToken, encryptSpotifyToken } from './spotify-token-vault.ts';
import { reportAppError } from './app-diagnostics.ts';

export type SpotifyServerConfig = {
  url: string;
  anonKey: string;
  serviceKey: string;
  clientId: string;
  clientSecret: string;
  tokenKey: string;
  stateSecret: string;
};

export type SpotifyContext = { user: User; admin: SupabaseClient; config: SpotifyServerConfig };

export class SpotifyServerError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export const spotifyServerConfig = (): SpotifyServerConfig => {
  const values = {
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    anonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
    clientId: process.env.SPOTIFY_CLIENT_ID,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
    tokenKey: process.env.SPOTIFY_TOKEN_ENCRYPTION_KEY,
    stateSecret: process.env.SPOTIFY_OAUTH_STATE_SECRET,
  };
  if (Object.values(values).some((value) => !value?.trim())) throw new SpotifyServerError(503, 'Spotify playback is not configured.');
  if (Buffer.from(values.tokenKey!, 'base64').length !== 32 || Buffer.byteLength(values.stateSecret!) < 32) {
    throw new SpotifyServerError(503, 'Spotify playback security is not configured.');
  }
  return values as SpotifyServerConfig;
};

export const createSpotifyAdmin = (config: SpotifyServerConfig) => createClient(config.url, config.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

export const resolveSpotifyUser = async (request: Request): Promise<SpotifyContext> => {
  const config = spotifyServerConfig();
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new SpotifyServerError(401, 'Sign in to connect Spotify.');
  const auth = createClient(config.url, config.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await auth.auth.getUser(token);
  if (error || !data.user) throw new SpotifyServerError(401, 'Sign in to connect Spotify.');
  const admin = createSpotifyAdmin(config);
  const entitlement = await admin.rpc('has_paid_entitlement', { target_user_id: data.user.id });
  if (entitlement.error) throw new SpotifyServerError(503, 'Account access could not be checked. Try again shortly.');
  if (entitlement.data !== true) throw new SpotifyServerError(403, 'Spotify playback is available for paid accounts.');
  return { user: data.user, admin, config };
};

export const requirePaidSpotifyUser = async (userId: string, config: SpotifyServerConfig) => {
  const admin = createSpotifyAdmin(config);
  const entitlement = await admin.rpc('has_paid_entitlement', { target_user_id: userId });
  if (entitlement.error) throw new SpotifyServerError(503, 'Account access could not be checked. Try again shortly.');
  if (entitlement.data !== true) throw new SpotifyServerError(403, 'Spotify playback is available for paid accounts.');
  return admin;
};

export const storeSpotifyTokens = async (admin: SupabaseClient, userId: string, config: SpotifyServerConfig, tokens: { access_token: string; refresh_token?: string; expires_in: number }, retainedRefreshToken?: string) => {
  const refreshToken = tokens.refresh_token ?? retainedRefreshToken;
  if (!refreshToken || !tokens.access_token || !Number.isFinite(tokens.expires_in)) throw new SpotifyServerError(502, 'Spotify did not return usable authorization. Reconnect and try again.');
  const { error } = await admin.from('spotify_connections').upsert({
    user_id: userId,
    refresh_token_encrypted: encryptSpotifyToken(refreshToken, config.tokenKey),
    access_token_encrypted: encryptSpotifyToken(tokens.access_token, config.tokenKey),
    access_token_expires_at: new Date(Date.now() + Math.max(0, tokens.expires_in - 30) * 1000).toISOString(),
    updated_at: new Date().toISOString(),
  });
  if (error) throw new SpotifyServerError(503, 'Spotify connection could not be saved. Try again.');
};

export const spotifyAccessToken = async ({ admin, user, config }: SpotifyContext, fetcher: typeof fetch = fetch) => {
  const { data, error } = await admin.from('spotify_connections').select('refresh_token_encrypted,access_token_encrypted,access_token_expires_at').eq('user_id', user.id).maybeSingle();
  if (error) throw new SpotifyServerError(503, 'Spotify connection could not be loaded. Try reconnecting.');
  if (!data) throw new SpotifyServerError(409, 'Connect Spotify in Settings to control playback.');
  if (Date.parse(data.access_token_expires_at) > Date.now()) return decryptSpotifyToken(data.access_token_encrypted, config.tokenKey);
  let refreshed;
  try {
    refreshed = await refreshSpotifyToken({ clientId: config.clientId, clientSecret: config.clientSecret, refreshToken: decryptSpotifyToken(data.refresh_token_encrypted, config.tokenKey) }, fetcher);
  } catch {
    throw new SpotifyServerError(401, 'Spotify authorization expired. Reconnect Spotify.');
  }
  await storeSpotifyTokens(admin, user.id, config, refreshed, decryptSpotifyToken(data.refresh_token_encrypted, config.tokenKey));
  return refreshed.access_token;
};

export const spotifyErrorResponse = (error: unknown) => {
  const status = error instanceof SpotifyServerError || error instanceof SpotifyPlaybackError ? error.status : 502;
  const reference = status >= 500 ? reportAppError(error, { feature: 'spotify', operation: 'request', stage: 'server', status, reason: error instanceof SpotifyPlaybackError ? error.code : undefined }) : undefined;
  const withReference = (message: string) => `${message}${reference ? ` Reference: ${reference}.` : ''}`;
  if (error instanceof SpotifyServerError) return Response.json({ error: withReference(error.message) }, { status: error.status });
  if (error instanceof SpotifyPlaybackError) {
    const messages = {
      auth_required: 'Spotify authorization expired. Reconnect Spotify.',
      premium_required: 'Spotify playback requires a Spotify Premium account.',
      device_unavailable: 'Spotify could not reach that device. Choose an available device.',
      rate_limited: 'Spotify is receiving too many requests. Wait a moment and try again.',
      spotify_api_error: 'Spotify playback is temporarily unavailable. Try again.',
    };
    return Response.json({ error: withReference(messages[error.code]) }, { status: error.status });
  }
  return Response.json({ error: withReference('Spotify playback is temporarily unavailable. Try again.') }, { status: 502 });
};
