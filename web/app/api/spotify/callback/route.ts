import { exchangeSpotifyCode, verifySpotifyOAuthState } from '../../../../lib/spotify-auth.ts';
import { requirePaidSpotifyUser, spotifyServerConfig, SpotifyServerError, storeSpotifyTokens } from '../../../../lib/server-spotify.ts';
import { reportAppError } from '../../../../lib/app-diagnostics.ts';

export const runtime = 'nodejs';

const stateCookieName = 'bp_spotify_oauth_state';

const cookieValue = (request: Request, name: string) => request.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`))?.slice(name.length + 1) ?? '';
const redirect = (url: URL, cookie: string) => new Response(null, { status: 303, headers: { location: url.toString(), 'set-cookie': cookie, 'cache-control': 'no-store' } });

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  let config: ReturnType<typeof spotifyServerConfig> | null = null;
  try { config = spotifyServerConfig(); }
  catch (error) { reportAppError(error, { feature: 'spotify', operation: 'connect', stage: 'configuration' }); }
  const state = requestUrl.searchParams.get('state') ?? '';
  const verified = config ? verifySpotifyOAuthState(state, config.stateSecret) : null;
  const cookie = cookieValue(request, stateCookieName);
  const fallback = new URL('/app?spotify=error', requestUrl.origin);
  const destination = verified ? new URL(verified.returnTo, requestUrl.origin) : fallback;
  const clearCookie = `${stateCookieName}=; Max-Age=0; Path=/api/spotify/callback; HttpOnly; SameSite=Lax${requestUrl.protocol === 'https:' ? '; Secure' : ''}`;
  let reference: string | undefined;

  try {
    if (!config || !verified || !cookie || cookie !== state) throw new Error('Spotify authorization state was invalid.');
    if (verified.userId.length > 200) throw new Error('Spotify authorization state was invalid.');
    if (requestUrl.searchParams.has('error')) {
      destination.searchParams.set('spotify', 'denied');
    } else {
      const code = requestUrl.searchParams.get('code');
      if (!code) throw new Error('Spotify authorization did not return a code.');
      const admin = await requirePaidSpotifyUser(verified.userId, config);
      const redirectUri = new URL('/api/spotify/callback', requestUrl.origin).toString();
      const tokens = await exchangeSpotifyCode({ clientId: config.clientId, clientSecret: config.clientSecret, code, redirectUri });
      await storeSpotifyTokens(admin, verified.userId, config, tokens);
      destination.searchParams.set('spotify', 'connected');
    }
    return redirect(destination, clearCookie);
  } catch (error) {
    const expected = error instanceof Error && [
      'Spotify authorization state was invalid.',
      'Spotify authorization did not return a code.',
    ].includes(error.message);
    if (!expected && (!(error instanceof SpotifyServerError) || error.status >= 500)) {
      reference = reportAppError(error, { feature: 'spotify', operation: 'connect', stage: 'callback' });
    }
    destination.searchParams.set('spotify', 'error');
    if (reference) destination.searchParams.set('spotify_ref', reference);
    return redirect(destination, clearCookie);
  }
}
