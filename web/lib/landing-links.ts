const PRODUCTION_APP_URL = 'https://app.breezypiano.com/?auth=1';
const LOCAL_APP_PATH = '/app?auth=1';

export function landingAppHref(
  vercelEnvironment: string | undefined,
  nodeEnvironment: string | undefined,
) {
  const isProduction = vercelEnvironment
    ? vercelEnvironment === 'production'
    : nodeEnvironment === 'production';
  return isProduction ? PRODUCTION_APP_URL : LOCAL_APP_PATH;
}
