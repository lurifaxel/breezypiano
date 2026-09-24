import { resolveSpotifyUser, spotifyErrorResponse } from '../../../../lib/server-spotify.ts';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const { admin, user } = await resolveSpotifyUser(request);
    const { data, error } = await admin.from('spotify_connections').select('user_id').eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return Response.json({ connected: Boolean(data) }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return spotifyErrorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const { admin, user } = await resolveSpotifyUser(request);
    const { error } = await admin.from('spotify_connections').delete().eq('user_id', user.id);
    if (error) throw error;
    return Response.json({ connected: false });
  } catch (error) {
    return spotifyErrorResponse(error);
  }
}
