export type AiMemoryCategory = 'preference' | 'ability' | 'goal';
export type AiMemory = { id: string; category: AiMemoryCategory; content: string; createdAt: number; updatedAt: number };

const maxMemories = 50;
const maxContentLength = 240;
const secretPattern = /(?:sk-[a-z0-9]|api\s*key|bearer\s+|password\s*[:=]|token\s*[:=]|secret\s*[:=]|credential\s*[:=])/i;
const words = (value: string) => new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2));

const isSafeContent = (content: string) => content.length > 0 && content.length <= maxContentLength && !secretPattern.test(content);

export const addMemory = (memories: AiMemory[], input: { category: AiMemoryCategory; content: string; now?: number }) => {
  const content = input.content.trim().replace(/\s+/g, ' ');
  if (!isSafeContent(content)) return memories;
  const now = input.now ?? Date.now();
  const incomingWords = words(content);
  const matchingIndex = memories.findIndex((memory) => memory.category === input.category && [...incomingWords].some((word) => words(memory.content).has(word)));
  const memory = { id: matchingIndex >= 0 ? memories[matchingIndex]!.id : crypto.randomUUID(), category: input.category, content, createdAt: matchingIndex >= 0 ? memories[matchingIndex]!.createdAt : now, updatedAt: now };
  return [...memories.slice(0, matchingIndex), memory, ...memories.slice(matchingIndex + 1)].slice(-maxMemories);
};

export const recallMemories = (memories: AiMemory[], request: { query: string; category?: AiMemoryCategory; limit?: number }) => {
  const queryWords = words(request.query);
  return memories
    .filter((memory) => !request.category || memory.category === request.category)
    .map((memory) => ({ memory, score: [...queryWords].filter((word) => words(memory.content).has(word)).length }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.memory.updatedAt - a.memory.updatedAt)
    .slice(0, Math.max(1, Math.min(request.limit ?? 5, 10)))
    .map(({ memory }) => memory);
};

export const readStoredMemories = (storage: Storage | undefined) => {
  try {
    const parsed = JSON.parse(storage?.getItem('breezypiano-ai-memory') ?? '[]') as unknown;
    return Array.isArray(parsed) ? parsed.filter((memory): memory is AiMemory => Boolean(memory && typeof memory === 'object' && typeof (memory as AiMemory).id === 'string' && typeof (memory as AiMemory).content === 'string')) : [];
  } catch { return []; }
};

export const writeStoredMemories = (storage: Storage | undefined, memories: AiMemory[]) => {
  try { storage?.setItem('breezypiano-ai-memory', JSON.stringify(memories.slice(-maxMemories))); window.dispatchEvent(new Event('breezypiano-memory-change')); } catch { /* local storage is optional */ }
};

export const deleteMemory = (memories: AiMemory[], id: string) => memories.filter((memory) => memory.id !== id);
