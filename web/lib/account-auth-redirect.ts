const appHosts = new Set(['app.breezypiano.com', 'localhost', '127.0.0.1']);
const authCallbackParams = [
  'error', 'error_code', 'error_description', 'state', 'code',
  'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token', 'id_token',
];

export const accountAuthRedirectUrl = (location: URL = new URL(window.location.href)) => {
  const target = new URL(location.href);
  if (!appHosts.has(target.hostname.toLowerCase())) target.pathname = '/app';
  for (const param of authCallbackParams) target.searchParams.delete(param);
  target.hash = '';
  return target.toString();
};
