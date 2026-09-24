export const ACTIVITY_SUMMARY_SETTING_KEY = 'breezypiano-dev-activity-summary';

export const showActivitySummarySetting = (environment: string | undefined, hostname: string) =>
  environment === 'development' && ['localhost', '127.0.0.1', '::1'].includes(hostname);

export const includeActivitySummary = (storage: Pick<Storage, 'getItem'>, environment: string | undefined) =>
  environment !== 'development' || storage.getItem(ACTIVITY_SUMMARY_SETTING_KEY) !== 'false';
