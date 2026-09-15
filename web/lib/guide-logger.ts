import {
  createAppLogEntry,
  exportAppLogs,
  getAppLogs,
  isAppLoggerVerbose,
  logAppEvent,
  setAppLoggerVerbose,
  type AppLogContext,
  type AppLogLevel,
  type AppLogEntry,
} from './app-logger.ts';

export type GuideLogLevel = AppLogLevel;
export type GuideLogContext = AppLogContext;
export type GuideLogEntry = AppLogEntry & { namespace: 'breezypiano:guide' };

const namespace = 'breezypiano:guide' as const;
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
): GuideLogEntry => createAppLogEntry(event, context, { ...overrides, namespace }) as GuideLogEntry;

export const serializeGuideLogs = (logs: GuideLogEntry[]) => logs.map((entry) => JSON.stringify(entry)).join('\n') + (logs.length ? '\n' : '');

export const setGuideLoggerVerbose = setAppLoggerVerbose;
export const startGuideRun = () => { guideRunId = createGuideRunId(); return guideRunId; };
export const getGuideRunId = () => guideRunId;
export const isGuideLoggerVerbose = isAppLoggerVerbose;
export const getGuideLogs = () => getAppLogs().filter((entry): entry is GuideLogEntry => entry.namespace === namespace);

type GuideRunContextInput = {
  songId: string;
  title: string;
  artist: string;
  sections: Array<{ name: string; targets: Array<{ name: string; mode: 'chord' | 'sequence' }> }>;
};

export const createGuideRunContext = ({ songId, title, artist, sections }: GuideRunContextInput) => {
  const targets = sections.flatMap((section, sectionIndex) => section.targets.map((target, chordIndex) => ({
    sectionIndex,
    chordIndex,
    name: target.name,
    mode: target.mode,
  })));
  return {
    songId,
    songTitle: title,
    songArtist: artist,
    sectionNames: sections.map((section) => section.name),
    targets,
    targetFingerprint: sections.flatMap((section) => [
      `${section.name}:${section.targets[0]?.name ?? ''}:${section.targets[0]?.mode ?? ''}`,
      ...section.targets.slice(1).map((target) => `${target.name}:${target.mode}`),
    ]).join('|'),
  };
};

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

export const logGuideEvent = (event: string, context: GuideLogContext = {}, level: GuideLogLevel = 'info') => logAppEvent(
  event,
  guideRunId ? { guideRunId, ...context } : context,
  level,
  namespace,
) as GuideLogEntry;

export const logGuideVerboseEvent = (event: string, context: GuideLogContext = {}) => {
  if (isGuideLoggerVerbose()) return logGuideEvent(event, context, 'debug');
  return null;
};

export const exportGuideLogs = () => exportAppLogs(getGuideLogs());
