import { normalizeSpotifyTrackUrl, spotifyTrackUri } from '../../../../lib/spotify.ts';
import { createSpotifyPlaybackClient } from '../../../../lib/spotify-playback.ts';
import { resolveSpotifyUser, spotifyAccessToken, spotifyErrorResponse } from '../../../../lib/server-spotify.ts';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    const context = await resolveSpotifyUser(request);
    const client = createSpotifyPlaybackClient(await spotifyAccessToken(context));
    const [devices, playback] = await Promise.all([client.getDevices(), client.getPlaybackState()]);
    return Response.json({ devices, playback }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    return spotifyErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await resolveSpotifyUser(request);
    const body = await request.json() as { action?: unknown; deviceId?: unknown; trackUrl?: unknown; positionMs?: unknown };
    const client = createSpotifyPlaybackClient(await spotifyAccessToken(context));
    const deviceId = typeof body.deviceId === 'string' && body.deviceId.trim() ? body.deviceId : '';
    if (!deviceId) return Response.json({ error: 'Choose an available Spotify device.' }, { status: 400 });
    if (body.action === 'play') {
      const trackUrl = normalizeSpotifyTrackUrl(body.trackUrl);
      const trackUri = spotifyTrackUri(trackUrl);
      if (!trackUri) return Response.json({ error: 'This song does not have a valid Spotify track link.' }, { status: 400 });
      await client.startTrack(trackUri, deviceId);
    } else if (body.action === 'pause') {
      await client.pause(deviceId);
    } else if (body.action === 'seek' && typeof body.positionMs === 'number' && Number.isFinite(body.positionMs)) {
      await client.seek(Math.max(0, body.positionMs), deviceId);
    } else {
      return Response.json({ error: 'That Spotify playback action is not supported.' }, { status: 400 });
    }
    return Response.json({ ok: true });
  } catch (error) {
    return spotifyErrorResponse(error);
  }
}
