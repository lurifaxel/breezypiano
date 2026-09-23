import { buildSpotifyAuthorizeUrl, createSpotifyOAuthState } from '../../../../lib/spotify-auth.ts';
import { resolveSpotifyUser, spotifyErrorResponse } from '../../../../lib/server-spotify.ts';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const { user, config } = await resolveSpotifyUser(request);
    const url = new URL(request.url);
    const returnTo = url.searchParams.get('returnTo') ?? '/app';
    const redirectUri = new URL('/api/spotify/callback', url.origin).toString();
    let state: string;
    try {
      state = createSpotifyOAuthState(user.id, returnTo, config.stateSecret);
    } catch {
      return Response.json({ error: 'Spotify sign-in must return to this app.' }, { status: 400 });
    }
    const response = Response.json({ url: buildSpotifyAuthorizeUrl({ clientId: config.clientId, redirectUri, state }) }, { headers: { 'cache-control': 'no-store' } });
    response.headers.append('set-cookie', `bp_spotify_oauth_state=${state}; Max-Age=600; Path=/api/spotify/callback; HttpOnly; SameSite=Lax${url.protocol === 'https:' ? '; Secure' : ''}`);
    return response;
  } catch (error) {
    return spotifyErrorResponse(error);
  }
}
