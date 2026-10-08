export type OAuthProvider = 'google' | 'azure' | 'apple';
export type OAuthAttempt = { flowId: string; provider: OAuthProvider; startedAt: number };

const storageKey = 'breezypiano-oauth-attempt';
export const oauthAttemptMaxAgeMs = 15 * 60 * 1000;
const callbackErrorKeys = ['error', 'error_code', 'error_description'] as const;
const callbackTransientKeys = [...callbackErrorKeys, 'state', 'code', 'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'id_token'];

export const startOAuthAttempt = (provider: OAuthProvider): OAuthAttempt => {
  const attempt = { flowId: crypto.randomUUID(), provider, startedAt: Date.now() };
  try { window.sessionStorage.setItem(storageKey, JSON.stringify(attempt)); } catch { /* OAuth can proceed when storage is unavailable. */ }
  return attempt;
};

export const readOAuthAttempt = (): OAuthAttempt | null => {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(storageKey) ?? 'null') as Partial<OAuthAttempt> | null;
    if (!value || typeof value.flowId !== 'string' || typeof value.startedAt !== 'number'
      || !['google', 'azure', 'apple'].includes(value.provider ?? '')) return null;
    return value as OAuthAttempt;
  } catch {
    return null;
  }
};

export const clearOAuthAttempt = () => {
  try { window.sessionStorage.removeItem(storageKey); } catch { /* Session storage is optional. */ }
};

export const sanitizeOAuthErrorDescription = (value: string) => value.slice(0, 400)
  .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
  .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
  .replace(/\b(code|state|token|access_token|refresh_token|client_secret|secret|authorization)\s*[:=]\s*[^\s&,;"']+/gi, '$1=[redacted]')
  .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted]');

const readParameter = (search: URLSearchParams, hash: URLSearchParams, key: string) => search.get(key) ?? hash.get(key);

export const consumeOAuthCallbackError = () => {
  const url = new URL(window.location.href);
  const search = new URLSearchParams(url.search);
  const hash = new URLSearchParams(url.hash.slice(1));
  const rawCode = readParameter(search, hash, 'error_code') ?? readParameter(search, hash, 'error');
  const rawDescription = readParameter(search, hash, 'error_description');
  if (!rawCode && !rawDescription) return null;

  for (const key of callbackTransientKeys) {
    search.delete(key);
    hash.delete(key);
  }
  url.search = search.toString();
  const remainingHash = hash.toString();
  url.hash = remainingHash ? `#${remainingHash}` : '';
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);

  const safeCode = rawCode && /^[A-Za-z0-9_.:-]{1,80}$/.test(rawCode) ? rawCode : 'oauth_error';
  const safeDescription = rawDescription ? sanitizeOAuthErrorDescription(rawDescription) : '';
  return { errorCode: safeCode, errorMessage: safeDescription || 'OAuth provider returned an error.' };
};
