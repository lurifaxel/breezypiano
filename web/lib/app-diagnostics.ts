import * as Sentry from '@sentry/nextjs';

const sentry = (Reflect.get(Sentry, 'default') as typeof Sentry | undefined) ?? Sentry;

export const resolveSentryEnvironment = (deploymentEnvironment?: string, nodeEnvironment?: string) =>
  deploymentEnvironment || nodeEnvironment || 'production';

const sentryContextKeys = new Set([
  'feature', 'operation', 'stage', 'provider', 'phase', 'status', 'statusCode', 'errorName',
  'errorCode', 'reason', 'requestId', 'count', 'length', 'durationMs', 'method', 'route',
]);

export const sanitizeSentryContext = (context: Record<string, unknown>) => Object.fromEntries(
  Object.entries(context).filter(([key, value]) => sentryContextKeys.has(key)
    && (typeof value === 'number' || typeof value === 'boolean'
      || (typeof value === 'string' && value.length <= 100 && /^[A-Za-z0-9_.:/-]*$/.test(value)))),
);

type SentryEventRecord = {
  user?: unknown;
  extra?: unknown;
  message?: string;
  logentry?: unknown;
  server_name?: unknown;
  threads?: unknown;
  spans?: Array<{ op?: string; description?: string; data?: Record<string, unknown>; tags?: Record<string, string | number | boolean> }>;
  tags?: Record<string, string | number | boolean>;
  contexts?: Record<string, Record<string, unknown> | undefined>;
  transaction?: string;
  request?: { method?: string; url?: string };
  exception?: { values?: Array<{ type?: string; value?: string; mechanism?: unknown; stacktrace?: { frames_omitted?: number[]; frames?: Array<Record<string, unknown>> } }> };
  breadcrumbs?: Array<{ category?: string; message?: string; timestamp?: number; level?: string; data?: Record<string, unknown> }>;
};

export const sanitizeSentryEvent = <T extends object>(event: T): T => {
  const record = event as T & SentryEventRecord;
  let path = record.request?.url ?? record.transaction ?? '';
  try { path = new URL(path, 'https://breezypiano.invalid').pathname; } catch { path = ''; }
  const route = path.match(/^\/api\/(ai|spotify)(?:\/([a-z-]+))?/);
  const inferred = route ? { feature: route[1]!, operation: route[2] ?? (route[1] === 'ai' ? 'chat' : 'request') } : { feature: 'app', operation: 'client' };
  record.user = undefined;
  record.extra = undefined;
  record.logentry = undefined;
  record.server_name = undefined;
  record.threads = undefined;
  if (record.request) record.request = { method: record.request.method, url: record.request.url?.split(/[?#]/, 1)[0] };
  if (record.message) record.message = 'Application error details redacted';
  if (record.transaction) record.transaction = record.transaction.split(/[?#]/, 1)[0];
  if (record.tags) record.tags = Object.fromEntries(Object.entries(record.tags).filter(([key, value]) =>
    ['environment', 'release', 'feature', 'operation', 'stage', 'provider', 'errorName', 'errorCode'].includes(key)
    && (typeof value !== 'string' || (value.length <= 100 && /^[A-Za-z0-9_.:/-]*$/.test(value)))));
  const exceptionType = record.exception?.values?.[0]?.type;
  const errorName = exceptionType && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(exceptionType) ? exceptionType : 'Error';
  const feature = String(record.tags?.feature ?? inferred.feature);
  const operation = String(record.tags?.operation ?? inferred.operation);
  record.tags = {
    ...record.tags,
    feature,
    operation,
    ...(record.exception?.values?.length ? {
      stage: record.tags?.stage ?? 'uncaught',
      errorName: record.tags?.errorName ?? errorName,
    } : {}),
  };
  if (record.contexts) {
    record.contexts = Object.fromEntries(['browser', 'os', 'device', 'trace', 'diagnostics'].flatMap((name) => {
      const context = record.contexts?.[name];
      const keys = name === 'diagnostics'
        ? Object.keys(sanitizeSentryContext(context ?? {}))
        : ['name', 'version', 'family', 'model', 'trace_id', 'span_id', 'op', 'status'];
      return context ? [[name, Object.fromEntries(Object.entries(context).filter(([key]) => keys.includes(key)))]] : [];
    }));
  }
  if (record.spans) {
    record.spans = record.spans.map((span) => ({
      ...span,
      description: span.op ?? 'span',
      data: span.data ? Object.fromEntries(Object.entries(span.data).filter(([key, value]) =>
        ['http.method', 'http.status_code', 'db.system', 'db.operation'].includes(key)
        && (typeof value !== 'string' || (value.length <= 100 && /^[A-Za-z0-9_.:/-]*$/.test(value))))) : undefined,
      tags: span.tags ? Object.fromEntries(Object.entries(span.tags).filter(([key, value]) =>
        ['feature', 'operation', 'stage', 'provider'].includes(key)
        && (typeof value !== 'string' || (value.length <= 100 && /^[A-Za-z0-9_.:/-]*$/.test(value))))) : undefined,
    }));
  }
  if (record.exception?.values) {
    record.exception.values = record.exception.values.map((value) => {
      const mechanism = value.mechanism && typeof value.mechanism === 'object'
        ? Object.fromEntries(Object.entries(value.mechanism).filter(([key]) => ['type', 'handled', 'synthetic', 'is_exception_group'].includes(key)))
        : undefined;
      const stacktrace = value.stacktrace ? {
        frames_omitted: value.stacktrace.frames_omitted,
        frames: value.stacktrace.frames?.map((frame) => {
          const absPath = typeof frame.abs_path === 'string' ? frame.abs_path : undefined;
          let safeAbsPath = absPath?.split(/[?#]/, 1)[0];
          if (absPath?.startsWith('http')) {
            try {
              const url = new URL(absPath);
              safeAbsPath = `${url.origin}${url.pathname}`;
            } catch { /* preserve non-URL bundler paths after removing query data */ }
          }
          return {
            ...Object.fromEntries(Object.entries(frame).filter(([key]) =>
              ['filename', 'function', 'module', 'lineno', 'colno', 'in_app', 'platform'].includes(key))),
            ...(safeAbsPath ? { abs_path: safeAbsPath } : {}),
          };
        }),
      } : undefined;
      const type = value.type && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(value.type) ? value.type : 'Error';
      return { ...value, type, value: `${feature}.${operation} failed (${type})`, mechanism, stacktrace };
    });
  }
  if (record.breadcrumbs) {
    record.breadcrumbs = record.breadcrumbs.map((breadcrumb) => ({
      category: breadcrumb.category && /^[A-Za-z0-9_.:-]{1,80}$/.test(breadcrumb.category) ? breadcrumb.category : 'app',
      message: breadcrumb.message && /^[A-Za-z0-9_.:-]{1,120}$/.test(breadcrumb.message) ? breadcrumb.message : 'event',
      timestamp: breadcrumb.timestamp,
      level: breadcrumb.level,
      data: sanitizeSentryContext(breadcrumb.data ?? {}),
    }));
  }
  return event;
};

const sanitizedError = (error: unknown, context: Record<string, unknown>) => {
  const original = error instanceof Error ? error : null;
  const name = original?.name && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(original.name) ? original.name : 'Error';
  const feature = typeof context.feature === 'string' ? context.feature : 'app';
  const operation = typeof context.operation === 'string' ? context.operation : 'operation';
  const safe = new Error(`${feature}.${operation} failed (${name})`);
  safe.name = name;
  if (original?.stack) safe.stack = `${safe.name}: ${safe.message}\n${original.stack.split('\n').slice(1, 31).join('\n')}`;
  return safe;
};

export const createAppErrorReporter = (capture: (error: Error, context: Record<string, unknown>) => string | undefined) =>
  (error: unknown, context: Record<string, unknown>) => {
    const original = error instanceof Error ? error : null;
    let code: unknown;
    try { code = original ? Reflect.get(original, 'code') : undefined; } catch { /* diagnostic metadata must not break error handling */ }
    const safeContext = sanitizeSentryContext({
      feature: 'app', operation: 'operation', stage: 'handled',
      ...context,
      errorName: original?.name,
      errorCode: typeof code === 'string' ? code : undefined,
    });
    return capture(sanitizedError(error, safeContext), safeContext);
  };

export const addAppBreadcrumb = (breadcrumb: Parameters<typeof Sentry.addBreadcrumb>[0]) => sentry.addBreadcrumb(breadcrumb);

const captureSanitizedError = createAppErrorReporter((error, context) => {
  let reference: string | undefined;
  sentry.withScope((scope) => {
    for (const key of ['feature', 'operation', 'stage', 'provider'] as const) {
      const value = context[key];
      if (typeof value === 'string') scope.setTag(key, value);
    }
    scope.setContext('diagnostics', context);
    reference = sentry.captureException(error);
  });
  return reference;
});

const reported = new WeakMap<object, string | undefined>();

export const reportAppError = (error: unknown, context: Record<string, unknown>) => {
  if (error !== null && (typeof error === 'object' || typeof error === 'function')) {
    if (reported.has(error)) return reported.get(error);
    const reference = captureSanitizedError(error, context);
    reported.set(error, reference);
    return reference;
  }
  return captureSanitizedError(error, context);
};
