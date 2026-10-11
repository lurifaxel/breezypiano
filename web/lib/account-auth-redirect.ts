const appHosts = new Set(['app.breezypiano.com', 'localhost', '127.0.0.1']);

export const accountAuthRedirectUrl = (location: URL = new URL(window.location.href)) => {
  const target = new URL(location.href);
  if (!appHosts.has(target.hostname.toLowerCase())) target.pathname = '/app';
  return target.toString();
};
