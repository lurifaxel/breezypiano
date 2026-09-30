import { addAppBreadcrumb, sanitizeSentryContext } from './app-diagnostics.ts';

export type AppLogLevel = 'info' | 'debug' | 'warn' | 'error';
export type AppLogContext = Record<string, unknown>;
export type AppLogEntry = {
  timestamp: string;
  sessionId: string;
  namespace: string;
  level: AppLogLevel;
  event: string;
  context: AppLogContext;
};

const MAX_ENTRIES = 1000;
const MAX_BEACON_BYTES = 48 * 1024;
const storageKey = 'breezypiano-diagnostics';
const pendingStorageKey = `${storageKey}-pending`;
const sessionId = `app-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const sensitiveKey = /^(api.?key|authorization|cookie|credential|password|prompt|secret|token|transcript|content|message|value)$/i;
const localTraceCredentialKey = /(api.?key|open.?ai.?key|access.?key|private.?key|authorization|cookie|credential|password|secret|token)/i;
const noisyKey = /^(key|code|x|y|repeat|modifiers)$/i;
const entries: AppLogEntry[] = readStoredEntries();
let pending: AppLogEntry[] = readPendingEntries();
let inFlight: AppLogEntry[] = [];
let verbose = true;
let flushTimer: number | null = null;

function readStoredEntries(): AppLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.slice(-MAX_ENTRIES) as AppLogEntry[] : [];
  } catch {
    return [];
  }
}

function readPendingEntries(): AppLogEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(pendingStorageKey) ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.slice(-MAX_ENTRIES) as AppLogEntry[] : [];
  } catch {
    return [];
  }
}

const writePendingEntries = (items: AppLogEntry[]) => {
  if (typeof window === 'undefined') return;
  try {
    if (items.length) window.localStorage.setItem(pendingStorageKey, JSON.stringify(items.slice(-MAX_ENTRIES)));
    else window.localStorage.removeItem(pendingStorageKey);
  } catch { /* diagnostics never block app actions */ }
};

const safeContext = (context: unknown): unknown => {
  if (context === null || typeof context === 'string' || typeof context === 'number' || typeof context === 'boolean') return context;
  if (typeof context === 'bigint') return Number(context);
  if (Array.isArray(context)) return context.slice(0, 20).map((item) => safeContext(item));
  if (typeof context !== 'object') return undefined;
  return Object.fromEntries(Object.entries(context).flatMap(([key, value]) => {
    if (sensitiveKey.test(key) || noisyKey.test(key)) return [];
    const safeValue = safeContext(value);
    return safeValue === undefined ? [] : [[key, safeValue]];
  }));
};

const redactLocalSecrets = (value: string) => value
  .replace(/(["']?authorization["']?\s*[:=]\s*["']?basic\s+)[^"',\s}]+/gi, '$1[redacted]')
  .replace(/(["']?(?:set-cookie|cookie)["']?\s*:\s*)(["'])(.*?)\2/gi, '$1$2[redacted]$2')
  .replace(/\b((?:set-cookie|cookie)\s*:\s*)[^\r\n]*/gi, '$1[redacted]')
  .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
  .replace(/\b(?:sk-[A-Za-z0-9_-]{8,}|sk_(?:live|test)_[A-Za-z0-9]{8,}|rk_(?:live|test)_[A-Za-z0-9]{8,})\b/g, '[redacted-api-key]')
  .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g, '[redacted-token]')
  .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[redacted-token]')
  .replace(/(https?:\/\/)[^/@\s:]+:[^/@\s]+@/gi, '$1[redacted]@')
  .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[redacted-private-key]')
  .replace(/([?&](?:api[_-]?key|openai[_-]?key|access[_-]?key|private[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret|authorization)=)[^&#\s]+/gi, '$1[redacted]')
  .replace(/\b(api[_-]?key|openai[_-]?key|access[_-]?key|private[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret|authorization)(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;&]+)/gi, '$1$2[redacted]');

const redactVoiceDialogValue = (record: Record<string, unknown>): Record<string, unknown> => {
  if (record.type === 'interact_with_dialog' && record.operation === 'fill'
    && typeof record.label === 'string' && /\b(password|passcode|api[\s_-]*key|access[\s_-]*key|token|secret|credential)\b/i.test(record.label)
    && typeof record.value === 'string') return { ...record, value: '[redacted]' };
  if (typeof record.arguments !== 'string') return record;
  try {
    const action = JSON.parse(record.arguments) as Record<string, unknown>;
    const safeAction = redactVoiceDialogValue({ ...action, type: 'interact_with_dialog' });
    if (safeAction.value !== action.value) return { ...record, arguments: JSON.stringify(Object.fromEntries(Object.entries(safeAction).filter(([key]) => key !== 'type'))) };
  } catch { /* incomplete provider tool arguments remain available in local traces */ }
  return record;
};

const localTraceContext = (context: unknown, key = ''): unknown => {
  if (key === 'output' && typeof context === 'string') {
    try { return JSON.stringify(localTraceContext(JSON.parse(context))); } catch { return redactLocalSecrets(context); }
  }
  if (typeof context === 'string') return redactLocalSecrets(context);
  if (context === null || typeof context === 'number' || typeof context === 'boolean') return context;
  if (typeof context === 'bigint') return Number(context);
  if (Array.isArray(context)) return context.map((item) => localTraceContext(item));
  if (typeof context !== 'object') return undefined;
  const safeRecord = { ...(context as Record<string, unknown>) };
  if (safeRecord.type === 'response.function_call_arguments.delta' && typeof safeRecord.delta === 'string') {
    safeRecord.delta = '[redacted argument delta]';
  }
  return Object.fromEntries(Object.entries(redactVoiceDialogValue(safeRecord)).flatMap(([key, value]) => {
    if (localTraceCredentialKey.test(key)) return [];
    const traceValue = localTraceContext(value, key);
    return traceValue === undefined ? [] : [[key, traceValue]];
  }));
};

export const sanitizeAppLogContext = (context: AppLogContext = {}): AppLogContext => safeContext(context) as AppLogContext;

export const createAppLogEntry = (
  event: string,
  context: AppLogContext = {},
  overrides: Partial<Pick<AppLogEntry, 'sessionId' | 'timestamp' | 'namespace' | 'level'>> = {},
): AppLogEntry => ({
  timestamp: overrides.timestamp ?? new Date().toISOString(),
  sessionId: overrides.sessionId ?? sessionId,
  namespace: overrides.namespace ?? 'breezypiano:app',
  level: overrides.level ?? 'info',
  event,
  context: sanitizeAppLogContext(context),
});

export const createLocalAppLogEntry = (
  event: string,
  context: AppLogContext = {},
  overrides: Partial<Pick<AppLogEntry, 'sessionId' | 'timestamp' | 'namespace' | 'level'>> = {},
): AppLogEntry => ({
  timestamp: overrides.timestamp ?? new Date().toISOString(),
  sessionId: overrides.sessionId ?? sessionId,
  namespace: overrides.namespace ?? 'breezypiano:app',
  level: overrides.level ?? 'debug',
  event,
  context: localTraceContext(context) as AppLogContext,
});

export const serializeAppLogs = (logs: AppLogEntry[]) => logs.map((entry) => JSON.stringify(entry)).join('\n') + (logs.length ? '\n' : '');

const isLocalDevelopment = () => typeof window !== 'undefined'
  && process.env.NODE_ENV !== 'production'
  && ['localhost', '127.0.0.1', '::1'].includes(window.location.hostname);

const persist = () => {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(storageKey, JSON.stringify(entries.slice(-MAX_ENTRIES))); } catch { /* diagnostics never block app actions */ }
};

const flush = () => {
  flushTimer = null;
  if (!pending.length || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
  const batch = pending;
  pending = [];
  inFlight = batch;
  void fetch('/api/debug-logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, entries: batch }),
  }).then((response) => {
    if (!response.ok) throw new Error('Diagnostic log upload failed');
    inFlight = [];
    writePendingEntries(pending);
  }).catch(() => {
    pending = [...batch, ...pending].slice(-MAX_ENTRIES);
    inFlight = [];
    writePendingEntries(pending);
  });
};

const flushOnPageHide = () => {
  if ((!pending.length && !inFlight.length) || !isLocalDevelopment()) return;
  const batch = [...inFlight, ...pending];
  pending = [];
  inFlight = [];
  if (typeof navigator === 'undefined' || !navigator.sendBeacon) {
    pending = batch.slice(-MAX_ENTRIES);
    writePendingEntries(pending);
    return;
  }
  const payloadSize = (items: AppLogEntry[]) => new Blob([JSON.stringify({ sessionId, entries: items })]).size;
  const chunks: AppLogEntry[][] = [];
  const failed: AppLogEntry[] = [];
  let chunk: AppLogEntry[] = [];
  for (const entry of batch) {
    const candidate = [...chunk, entry];
    if (chunk.length && payloadSize(candidate) > MAX_BEACON_BYTES) {
      chunks.push(chunk);
      chunk = [entry];
    } else {
      chunk = candidate;
    }
    if (payloadSize(chunk) > MAX_BEACON_BYTES) {
      failed.push(...chunk);
      chunk = [];
    }
  }
  if (chunk.length) chunks.push(chunk);
  for (let index = 0; index < chunks.length; index += 1) {
    const items = chunks[index];
    try {
      const body = JSON.stringify({ sessionId, entries: items });
      if (!navigator.sendBeacon('/api/debug-logs', new Blob([body], { type: 'application/json' }))) failed.push(...items);
    } catch {
      failed.push(...chunks.slice(index).flat());
      break;
    }
  }
  pending = failed.slice(-MAX_ENTRIES);
  writePendingEntries(pending);
};

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushOnPageHide);

if (isLocalDevelopment() && typeof window !== 'undefined') {
  window.addEventListener('error', (event) => logAppEvent('runtime.error', {
    message: event.message,
    filename: event.filename,
    line: event.lineno,
    column: event.colno,
    errorName: event.error instanceof Error ? event.error.name : undefined,
    stack: event.error instanceof Error ? event.error.stack : undefined,
  }, 'error', 'breezypiano:runtime'));
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    logAppEvent('runtime.unhandled_rejection', reason instanceof Error
      ? { errorName: reason.name, message: reason.message, stack: reason.stack }
      : { reason: typeof reason === 'string' ? reason : Object.prototype.toString.call(reason) }, 'error', 'breezypiano:runtime');
  });
}

const queueFlush = () => {
  if (flushTimer === null && typeof window !== 'undefined') flushTimer = window.setTimeout(flush, 250);
};

if (pending.length && isLocalDevelopment()) queueFlush();

export const setAppLoggerVerbose = (enabled: boolean) => { verbose = enabled; };
export const isAppLoggerVerbose = () => verbose;
export const getAppLogs = () => [...entries];

export const logAppEvent = (event: string, context: AppLogContext = {}, level: AppLogLevel = 'info', namespace = 'breezypiano:app') => {
  const local = isLocalDevelopment();
  const entry = local
    ? createLocalAppLogEntry(event, context, { level, namespace })
    : createAppLogEntry(event, context, { level, namespace });
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  persist();
  if (local || level !== 'debug' || verbose) {
    const consoleMethod = level === 'error' ? console.error : level === 'warn' ? console.warn : level === 'debug' ? console.debug : console.info;
    consoleMethod(`[${namespace}] ${event}`, entry.context);
    addAppBreadcrumb({
      category: namespace,
      message: event,
      level: level === 'debug' ? 'debug' : level === 'warn' ? 'warning' : level,
      data: sanitizeSentryContext(entry.context),
    });
    pending.push(entry);
    if (pending.length > MAX_ENTRIES) pending.splice(0, pending.length - MAX_ENTRIES);
    queueFlush();
  }
  return entry;
};

export const logLocalAppEvent = (event: string, context: AppLogContext = {}, level: AppLogLevel = 'debug', namespace = 'breezypiano:app') => {
  if (!isLocalDevelopment()) return null;
  const entry = createLocalAppLogEntry(event, context, { level, namespace });
  const consoleMethod = level === 'error' ? console.error : level === 'warn' ? console.warn : level === 'debug' ? console.debug : console.info;
  consoleMethod(`[${namespace}] ${event}`, entry.context);
  pending.push(entry);
  if (pending.length > MAX_ENTRIES) pending.splice(0, pending.length - MAX_ENTRIES);
  queueFlush();
  return entry;
};

export const resetAppLogsForTests = () => {
  entries.splice(0, entries.length);
  pending = [];
  inFlight = [];
};
