import * as Sentry from '@sentry/nextjs';

const sentry = (Reflect.get(Sentry, 'default') as typeof Sentry | undefined) ?? Sentry;

export const resolveSentryEnvironment = (deploymentEnvironment?: string, nodeEnvironment?: string) =>
  deploymentEnvironment || nodeEnvironment || 'production';

const sentryContextKeys = new Set([
  'feature', 'operation', 'stage', 'provider', 'phase', 'status', 'statusCode', 'errorName', 'errorType',
  'errorCode', 'oauthAttemptPresent', 'reason', 'requestId', 'count', 'length', 'durationMs', 'decisionLatencyMs', 'providerLatencyMs', 'inputTokens', 'outputTokens', 'method', 'route',
  'issueKind', 'area',
  'errorStatus', 'errorConstraint', 'errorMessage', 'errorDetails', 'errorHint', 'errorCause',
  'saveType', 'writeId', 'writerId', 'currentWriterId', 'expectedRevision', 'currentRevision',
  'expectedRevisionAgeMs', 'currentRevisionAgeMs', 'writeDurationMs', 'sameWriter',
]);
const errorTextKeys = new Set(['errorMessage', 'errorDetails', 'errorHint', 'errorCause']);

const safeErrorText = (value: unknown) => {
  if (typeof value !== 'string') return undefined;
  return value.slice(0, 1000)
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b(token|password|api[_-]?key|authorization|cookie|secret)(\s*[:=]\s*|\s+)(?:"[^"]*"|'[^']*'|[^\s,;]+)/gi, '$1$2[redacted]');
};

const capabilityGapKinds = ['missing_capability', 'unsupported_action', 'tool_failure', 'user_frustration'] as const;
const capabilityGapAreas = ['voice_navigation', 'dialog', 'chat', 'songs', 'practice', 'settings', 'other'] as const;
export type CapabilityGap = { issueKind: typeof capabilityGapKinds[number]; area: typeof capabilityGapAreas[number] };

export const createCapabilityGapReporter = (capture: (event: {
  message: string;
  tags: Record<string, string>;
  fingerprint: string[];
  context: Record<string, string>;
}) => string | undefined) => (value: unknown) => {
  if (!value || typeof value !== 'object') return undefined;
  const { issueKind, area } = value as Record<string, unknown>;
  if (!capabilityGapKinds.includes(issueKind as CapabilityGap['issueKind'])
    || !capabilityGapAreas.includes(area as CapabilityGap['area'])) return undefined;
  const safe = { feature: 'ai', operation: 'capability_gap', issueKind: issueKind as string, area: area as string };
  return capture({
    message: 'AI capability gap reported',
    tags: safe,
    fingerprint: ['ai-capability-gap', safe.issueKind, safe.area],
    context: safe,
  });
};

export const sanitizeSentryContext = (context: Record<string, unknown>) => Object.fromEntries(
  Object.entries(context).filter(([key, value]) => sentryContextKeys.has(key)
    && (typeof value === 'number' || typeof value === 'boolean'
      || (typeof value === 'string' && (errorTextKeys.has(key)
        ? Boolean(safeErrorText(value))
        : value.length <= 100 && /^[A-Za-z0-9_.:/-]*$/.test(value))))),
);

const sentryDiagnosticTagKeys = [
  'feature', 'operation', 'stage', 'provider', 'errorName', 'errorCode', 'errorType', 'errorStatus', 'oauthAttemptPresent', 'saveType',
] as const;

export const createSentryDiagnosticTags = (context: Record<string, unknown>): Record<string, string> => {
  const safe = sanitizeSentryContext(context);
  return Object.fromEntries(sentryDiagnosticTagKeys.flatMap((key) => {
    const value = safe[key];
    if (typeof value === 'string') return [[key, value]];
    if (typeof value === 'number' || typeof value === 'boolean') return [[key, String(value)]];
    return [];
  }));
};

export const createAppWarningReporter = (capture: (context: Record<string, unknown>) => string | undefined) =>
  (context: Record<string, unknown>) => capture(sanitizeSentryContext(context));

const captureAppWarning = createAppWarningReporter((context) => {
  let reference: string | undefined;
  sentry.withScope((scope) => {
    for (const [key, value] of Object.entries(createSentryDiagnosticTags(context))) scope.setTag(key, value);
    scope.setContext('diagnostics', context);
    reference = sentry.captureMessage('Application warning', 'warning');
  });
  return reference;
});

export const reportAppWarning = (context: Record<string, unknown>) => captureAppWarning(context);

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
    ['environment', 'release', 'feature', 'operation', 'stage', 'provider', 'errorName', 'errorCode', 'errorType', 'errorStatus', 'oauthAttemptPresent', 'issueKind', 'area', 'saveType'].includes(key)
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

const field = (error: object, key: string) => {
  try { return Reflect.get(error, key) as unknown; } catch { return undefined; }
};

const errorObject = (error: unknown): object | null => error !== null && typeof error === 'object' ? error : null;

const formatErrorCause = (cause: object) => {
  const name = field(cause, 'name');
  const code = field(cause, 'code');
  const message = safeErrorText(field(cause, 'message'));
  const status = field(cause, 'status') ?? field(cause, 'statusCode');
  const safeCode = typeof code === 'string' ? safeErrorText(code) : undefined;
  const label = typeof name === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(name) ? name : 'Error';
  return `${label}${message ? `: ${message}` : ''}${safeCode ? ` (${safeCode}${typeof status === 'number' ? `, ${status}` : ''})` : ''}`;
};

const errorCauseSummary = (error: unknown) => {
  const causes: string[] = [];
  const root = errorObject(error);
  let cause = root ? field(root, 'cause') : undefined;
  for (let depth = 0; depth < 3 && cause && typeof cause === 'object'; depth += 1) {
    causes.push(formatErrorCause(cause));
    cause = field(cause, 'cause');
  }
  return causes.length ? safeErrorText(causes.join(' <- ')) : undefined;
};

const accountErrorDetails = (original: object | null, code: unknown) => ({
  errorConstraint: code === '23505' && original
    ? field(original, 'message')?.toString().match(/violates unique constraint "([A-Za-z_][A-Za-z0-9_]{0,62})"/)?.[1]
    : undefined,
  errorMessage: original ? safeErrorText(field(original, 'message')) : undefined,
  errorDetails: original ? safeErrorText(field(original, 'details')) : undefined,
  errorHint: original ? safeErrorText(field(original, 'hint')) : undefined,
  errorCause: errorCauseSummary(original),
});

export const createAppErrorReporter = (capture: (error: Error, context: Record<string, unknown>) => string | undefined) =>
  (error: unknown, context: Record<string, unknown>) => {
    const original = errorObject(error);
    const rawName = original ? field(original, 'name') : undefined;
    const name = typeof rawName === 'string' && /^[A-Za-z][A-Za-z0-9_.-]{0,80}$/.test(rawName) ? rawName : 'Error';
    const code = original ? field(original, 'code') : undefined;
    const contextCode = context.errorCode;
    const status = original ? field(original, 'status') ?? field(original, 'statusCode') : undefined;
    const contextStatus = context.status ?? context.statusCode;
    const errorStatus = typeof status === 'number' ? status : contextStatus;
    const includeDetails = context.feature === 'account' && context.operation === 'sync';
    const includeStatus = includeDetails || (context.feature === 'ai-coach' && context.operation === 'chat');
    const safeContext = sanitizeSentryContext({
      feature: 'app', operation: 'operation', stage: 'handled',
      ...context,
      errorName: name,
      errorCode: typeof code === 'string' ? code : typeof contextCode === 'string' ? contextCode : undefined,
      errorStatus: includeStatus && typeof errorStatus === 'number' ? errorStatus : undefined,
      ...(includeDetails ? accountErrorDetails(original, code) : {}),
    });
    return capture(sanitizedError(error, safeContext), safeContext);
  };

export const addAppBreadcrumb = (breadcrumb: Parameters<typeof Sentry.addBreadcrumb>[0]) => sentry.addBreadcrumb(breadcrumb);

const captureSanitizedError = createAppErrorReporter((error, context) => {
  let reference: string | undefined;
  sentry.withScope((scope) => {
    for (const [key, value] of Object.entries(createSentryDiagnosticTags(context))) scope.setTag(key, value);
    scope.setContext('diagnostics', context);
    reference = sentry.captureException(error);
  });
  return reference;
});

const captureCapabilityGap = createCapabilityGapReporter((event) => {
  let reference: string | undefined;
  sentry.withScope((scope) => {
    for (const [key, value] of Object.entries(event.tags)) scope.setTag(key, value);
    scope.setContext('diagnostics', event.context);
    scope.setFingerprint(event.fingerprint);
    reference = sentry.captureMessage(event.message, 'info');
  });
  return reference;
});

export const reportCapabilityGap = (value: unknown) => captureCapabilityGap(value);

const reported = new WeakMap<object, Map<string, string | undefined>>();

export const reportAppError = (error: unknown, context: Record<string, unknown>) => {
  if (error !== null && (typeof error === 'object' || typeof error === 'function')) {
    const defaults = { feature: 'app', operation: 'operation', stage: 'handled' };
    const key = Object.entries(defaults).map(([field, fallback]) => {
      const value = context[field];
      return typeof value === 'string' ? value : fallback;
    }).join('/');
    const previous = reported.get(error);
    if (previous?.has(key)) return previous.get(key);
    const reference = captureSanitizedError(error, context);
    if (previous) previous.set(key, reference);
    else reported.set(error, new Map([[key, reference]]));
    return reference;
  }
  return captureSanitizedError(error, context);
};
