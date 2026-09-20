export type SpotifyDevice = {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
};

export type SpotifyPlaybackErrorCode =
  | 'auth_required'
  | 'premium_required'
  | 'device_unavailable'
  | 'rate_limited'
  | 'spotify_api_error';

export class SpotifyPlaybackError extends Error {
  readonly code: SpotifyPlaybackErrorCode;
  readonly status: number;

  constructor(code: SpotifyPlaybackErrorCode, status: number) {
    super(code);
    this.code = code;
    this.status = status;
    this.name = 'SpotifyPlaybackError';
  }
}

type SpotifyFetcher = typeof fetch;

const apiUrl = 'https://api.spotify.com/v1/me/player';

const query = (path: string, parameters: Record<string, string | number>) => {
  const search = new URLSearchParams(Object.entries(parameters).map(([key, value]) => [key, String(value)]));
  return `${apiUrl}${path}?${search}`;
};

const errorCode = (status: number): SpotifyPlaybackErrorCode => {
  if (status === 401) return 'auth_required';
  if (status === 403) return 'premium_required';
  if (status === 404) return 'device_unavailable';
  if (status === 429) return 'rate_limited';
  return 'spotify_api_error';
};

const request = async <T>(accessToken: string, fetcher: SpotifyFetcher, url: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  headers.set('authorization', `Bearer ${accessToken}`);
  if (init.body) headers.set('content-type', 'application/json');
  const response = await fetcher(url, {
    ...init,
    headers,
  });
  if (!response.ok) throw new SpotifyPlaybackError(errorCode(response.status), response.status);
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
};

export const createSpotifyPlaybackClient = (accessToken: string, fetcher: SpotifyFetcher = fetch) => ({
  getDevices: () => request<{ devices: SpotifyDevice[] }>(accessToken, fetcher, `${apiUrl}/devices`).then((result) => result.devices),
  getPlaybackState: () => request<unknown>(accessToken, fetcher, apiUrl),
  startTrack: (trackUri: string, deviceId: string) => request<void>(accessToken, fetcher, query('/play', { device_id: deviceId }), { method: 'PUT', body: JSON.stringify({ uris: [trackUri] }) }),
  pause: (deviceId: string) => request<void>(accessToken, fetcher, query('/pause', { device_id: deviceId }), { method: 'PUT' }),
  seek: (positionMs: number, deviceId: string) => request<void>(accessToken, fetcher, query('/seek', { position_ms: Math.max(0, Math.round(positionMs)), device_id: deviceId }), { method: 'PUT' }),
});
