export type GuideLogLevel = 'info' | 'debug' | 'warn' | 'error';
export type GuideLogContext = Record<string, unknown>;
export type GuideLogEntry = {
  timestamp: string;
  sessionId: string;
  namespace: 'pianopal:guide';
  level: GuideLogLevel;
  event: string;
  context: GuideLogContext;
};

const MAX_ENTRIES = 1000;
const namespace = 'pianopal:guide' as const;
const DEFAULT_VERBOSE = true;
const sessionId = `guide-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const entries: GuideLogEntry[] = [];
let pending: GuideLogEntry[] = [];
let verbose = DEFAULT_VERBOSE;
let flushTimer: number | null = null;
let guideRunId: string | null = null;

export const createGuideRunId = () => `run-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const sanitizeInteractionContext = (context: GuideLogContext) => {
  const safeKeys = ['key', 'code', 'target', 'role', 'name', 'id', 'view', 'x', 'y', 'repeat', 'modifiers', 'editable', 'handled', 'prevented', 'action'];
  return Object.fromEntries(safeKeys.filter((key) => key in context).map((key) => [key, context[key]]));
};

export const createGuideLogEntry = (
  event: string,
  context: GuideLogContext = {},
  overrides: Partial<Pick<GuideLogEntry, 'sessionId' | 'timestamp' | 'level'>> = {},
): GuideLogEntry => ({
  timestamp: overrides.timestamp ?? new Date().toISOString(),
  sessionId: overrides.sessionId ?? sessionId,
  namespace,
  level: overrides.level ?? 'info',
  event,
  context,
});

export const serializeGuideLogs = (logs: GuideLogEntry[]) => logs.map((entry) => JSON.stringify(entry)).join('\n') + (logs.length ? '\n' : '');

const flush = () => {
  flushTimer = null;
  if (!pending.length || typeof window === 'undefined' || process.env.NODE_ENV === 'production') return;
  const batch = pending;
  pending = [];
  void fetch('/api/debug-logs', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ sessionId, entries: batch }),
  }).catch(() => { pending = [...batch, ...pending].slice(-MAX_ENTRIES); });
};

const queueFlush = () => {
  if (flushTimer === null && typeof window !== 'undefined') flushTimer = window.setTimeout(flush, 250);
};

export const setGuideLoggerVerbose = (enabled: boolean) => { verbose = enabled; };
export const startGuideRun = () => { guideRunId = createGuideRunId(); return guideRunId; };
export const getGuideRunId = () => guideRunId;
export const isGuideLoggerVerbose = () => verbose;
export const getGuideLogs = () => [...entries];

export type GuideVisualOccurrence = {
  sectionId: string;
  sectionIndex: number;
  chordIndex: number;
  sectionRepeat: number;
  chordRepeat: number;
  name: string;
};

export type GuideVisualShardState = GuideVisualOccurrence & {
  state: 'current' | 'following' | 'matched' | 'idle';
};

export const buildGuideVisualShardStates = (
  occurrences: GuideVisualOccurrence[],
  currentIndex: number,
  matchedIndex: number | null,
  playing: boolean,
): GuideVisualShardState[] => occurrences.map((occurrence, index) => ({
  ...occurrence,
  state: playing && index === currentIndex
    ? 'current'
    : playing && index === currentIndex + 1
      ? 'following'
      : matchedIndex === index
        ? 'matched'
        : 'idle',
}));

export const logGuideEvent = (event: string, context: GuideLogContext = {}, level: GuideLogLevel = 'info') => {
  const entry = createGuideLogEntry(event, guideRunId ? { guideRunId, ...context } : context, { level });
  entries.push(entry);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  if (level !== 'debug' || verbose) {
    console.info(`[${namespace}] ${event}`, context);
    pending.push(entry);
    if (pending.length > MAX_ENTRIES) pending.splice(0, pending.length - MAX_ENTRIES);
    queueFlush();
  }
  return entry;
};

export const logGuideVerboseEvent = (event: string, context: GuideLogContext = {}) => {
  if (verbose) return logGuideEvent(event, context, 'debug');
  return null;
};

export const exportGuideLogs = () => {
  if (typeof window === 'undefined') return false;
  const blob = new Blob([serializeGuideLogs(entries)], { type: 'application/x-ndjson' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `pianopal-guide-${new Date().toISOString().replace(/[:.]/g, '-')}.jsonl`;
  link.click();
  URL.revokeObjectURL(url);
  return true;
};
