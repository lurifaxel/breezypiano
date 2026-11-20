export type SentrySourceMapBuildState = {
  isVercelBuild: boolean;
  sentryConfigured: boolean;
  authTokenConfigured: boolean;
};

export const shouldWarnSentrySourceMapTokenMissing = ({
  isVercelBuild,
  sentryConfigured,
  authTokenConfigured,
}: SentrySourceMapBuildState): boolean => isVercelBuild && sentryConfigured && !authTokenConfigured;
