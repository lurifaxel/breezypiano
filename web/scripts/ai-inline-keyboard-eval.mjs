export function evaluateInlineSequence(visual, expectations) {
  const failures = [];
  const notes = visual?.notes;
  if (!Array.isArray(notes) || notes.length < 3) {
    failures.push('sequence must contain at least three notes');
    return { failures };
  }

  if (
    !Number.isInteger(visual.bpm) ||
    visual.bpm < expectations.bpmRange[0] ||
    visual.bpm > expectations.bpmRange[1]
  ) {
    failures.push(
      `tempo must be between ${expectations.bpmRange[0]} and ${expectations.bpmRange[1]} BPM`,
    );
  }
  if (
    notes.some(
      (note) =>
        !note ||
        typeof note !== 'object' ||
        !Number.isInteger(note.pitch) ||
        note.pitch < 21 ||
        note.pitch > 108 ||
        !Number.isFinite(note.start) ||
        note.start < 0 ||
        !Number.isFinite(note.duration) ||
        note.duration <= 0,
    )
  ) {
    failures.push(
      'notes must have valid pitches, non-negative starts, and positive durations',
    );
    return { failures };
  }

  const ordered = [...notes].sort((a, b) => a.start - b.start);
  if (ordered.some((note, index) => note !== notes[index]))
    failures.push('notes must be ordered by start time');
  const intervals = ordered
    .slice(1)
    .map((note, index) => note.start - ordered[index].start);
  if (intervals.some((interval) => interval <= 0))
    failures.push('melody notes must have increasing start times');
  if (expectations.even && intervals.length > 1) {
    const sortedIntervals = [...intervals].sort((a, b) => a - b);
    const median = sortedIntervals[Math.floor(sortedIntervals.length / 2)];
    const timingUnit =
      Math.max(...notes.map((note) => note.start + note.duration)) <= 32
        ? 1
        : 60000 /
          (Number.isFinite(visual.bpm) && visual.bpm > 0 ? visual.bpm : 100);
    if (
      intervals.some(
        (interval) =>
          Math.abs(interval - median) >
          Math.max(0.15 * timingUnit, median * 0.25),
      )
    ) {
      failures.push('note starts must have an even pulse');
    }
  }

  if (
    expectations.articulation === 'flowing' &&
    ordered
      .slice(0, -1)
      .some(
        (note, index) => note.start + note.duration <= ordered[index + 1].start,
      )
  ) {
    failures.push('consecutive notes must overlap for flowing phrasing');
  }
  if (
    expectations.articulation === 'detached' &&
    ordered
      .slice(0, -1)
      .some(
        (note, index) => note.start + note.duration > ordered[index + 1].start,
      )
  ) {
    failures.push('notes must not overlap for detached phrasing');
  }

  return { failures };
}

export function parseJudgeResult(response) {
  const prefix = 'AI-EVAL-007';
  if (response?.status !== 'completed')
    throw new Error(`${prefix}: judge response did not complete`);
  const text = response.output
    ?.flatMap((item) => (item.type === 'message' ? item.content : []))
    .find((item) => item.type === 'output_text')?.text;
  if (typeof text !== 'string')
    throw new Error(`${prefix}: judge returned no structured result`);

  let result;
  try {
    result = JSON.parse(text);
  } catch {
    throw new Error(`${prefix}: judge returned invalid JSON`);
  }
  if (
    typeof result.pass !== 'boolean' ||
    !Number.isInteger(result.score) ||
    result.score < 1 ||
    result.score > 5 ||
    typeof result.rationale !== 'string' ||
    !Array.isArray(result.failures) ||
    result.failures.some((failure) => typeof failure !== 'string')
  ) {
    throw new Error(`${prefix}: judge result has an invalid shape`);
  }
  return result;
}
