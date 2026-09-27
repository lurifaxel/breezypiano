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
const storageKey = 'breezypiano-diagnostics';
const sessionId = `app-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const sensitiveKey = /^(api.?key|authorization|cookie|credential|password|prompt|secret|token|transcript|content|message|value)$/i;
const localTraceCredentialKey = /^(api.?key|authorization|cookie|credential|password|secret|.*token)$/i;
const noisyKey = /^(key|code|x|y|repeat|modifiers)$/i;
const entries: AppLogEntry[] = readStoredEntries();
let pending: AppLogEntry[] = [];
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

const localTraceContext = (context: unknown, key = '', parentName = ''): unknown => {
  if (key === 'output' && typeof context === 'string') {
    try { return JSON.stringify(localTraceContext(JSON.parse(context))); } catch { return context; }
  }
  if (context === null || typeof context === 'string' || typeof context === 'number' || typeof context === 'boolean') return context;
  if (typeof context === 'bigint') return Number(context);
  if (Array.isArray(context)) return context.map((item) => localTraceContext(item));
  if (typeof context !== 'object') return undefined;
  const name = typeof (context as Record<string, unknown>).name === 'string' ? (context as Record<string, string>).name : parentName;
  return Object.fromEntries(Object.entries(context).flatMap(([key, value]) => {
    if (localTraceCredentialKey.test(key) || key === 'memories' || (key === 'arguments' && ['remember_memory', 'recall_memory'].includes(name))) return [];
    const traceValue = localTraceContext(value, key, name);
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
  }).then(() => { inFlight = []; }).catch(() => {
    pending = [...batch, ...pending].slice(-MAX_ENTRIES);
    inFlight = [];
  });
};

const flushOnPageHide = () => {
  if ((!pending.length && !inFlight.length) || !isLocalDevelopment() || typeof navigator === 'undefined' || !navigator.sendBeacon) return;
  const batch = [...inFlight, ...pending];
  pending = [];
  inFlight = [];
  try {
    const sent = navigator.sendBeacon('/api/debug-logs', new Blob([JSON.stringify({ sessionId, entries: batch })], { type: 'application/json' }));
    if (!sent) pending = [...batch, ...pending].slice(-MAX_ENTRIES);
  } catch {
    pending = [...batch, ...pending].slice(-MAX_ENTRIES);
  }
};

if (typeof window !== 'undefined') window.addEventListener('pagehide', flushOnPageHide);

const queueFlush = () => {
  if (flushTimer === null && typeof window !== 'undefined') flushTimer = window.setTimeout(flush, 250);
};

export const setAppLoggerVerbose = (enabled: boolean) => { verbose = enabled; };
export const isAppLoggerVerbose = () => verbose;
export const getAppLogs = () => [...entries];

export const logAppEvent = (event: string, context: AppLogContext = {}, level: AppLogLevel = 'info', namespace = 'breezypiano:app') => {
  const entry = createAppLogEntry(event, context, { level, namespace });
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  persist();
  if (level !== 'debug' || verbose) {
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
