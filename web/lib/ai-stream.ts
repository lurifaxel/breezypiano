export type AiStreamEvent = Record<string, unknown>;

export const consumeSseBuffer = (buffer: string, flush = false): { events: AiStreamEvent[]; remainder: string; parseErrors: number } => {
  const lines = buffer.split(/\r?\n/);
  const hasCompleteTrailingLine = /\r?\n$/.test(buffer);
  const remainder = flush || hasCompleteTrailingLine ? '' : lines.pop() ?? '';
  const events: AiStreamEvent[] = [];
  let parseErrors = 0;
  let dataLines: string[] = [];

  const emit = () => {
    if (!dataLines.length) return;
    const data = dataLines.join('\n').trim();
    dataLines = [];
    if (!data) return;
    if (data === '[DONE]') { events.push({ type: '__done__' }); return; }
    try {
      const parsed = JSON.parse(data) as AiStreamEvent;
      if (parsed && typeof parsed === 'object') events.push(parsed);
    } catch {
      parseErrors += 1;
    }
  };

  for (const line of lines) {
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
    else if (!line.trim()) emit();
  }
  if (flush) emit();
  return { events, remainder, parseErrors };
};
