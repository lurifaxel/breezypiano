export type TimingSource = 'midi' | 'microphone';

export type TimingEvent = {
  time: number;
  source: TimingSource;
};

export type TimingAnalysis = {
  count: number;
  averageOffsetMs: number;
  earlyCount: number;
  lateCount: number;
  onTimeCount: number;
  assessment: string;
};

const ON_TIME_THRESHOLD_MS = 15;

export function analyzeTiming(events: readonly TimingEvent[], options: { bpm: number; startedAt: number }): TimingAnalysis {
  const beatMs = 60000 / options.bpm;
  const offsets = events.map((event, index) => event.time - (options.startedAt + beatMs * (index + 1)));
  const averageOffsetMs = offsets.length ? Math.round(offsets.reduce((sum, offset) => sum + offset, 0) / offsets.length) : 0;
  const earlyCount = offsets.filter((offset) => offset < -ON_TIME_THRESHOLD_MS).length;
  const lateCount = offsets.filter((offset) => offset > ON_TIME_THRESHOLD_MS).length;
  const onTimeCount = offsets.length - earlyCount - lateCount;
  const assessment = !offsets.length
    ? 'No timing evidence was captured.'
    : onTimeCount === offsets.length
      ? 'Consistently on time.'
      : Math.abs(averageOffsetMs) <= 40
        ? 'Mostly on time, with small timing drift.'
        : averageOffsetMs > 0
          ? 'You tend to play late.'
          : 'You tend to play early.';
  return { count: offsets.length, averageOffsetMs, earlyCount, lateCount, onTimeCount, assessment };
}
