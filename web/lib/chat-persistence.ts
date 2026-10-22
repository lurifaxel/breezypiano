import { reportAppError } from './app-diagnostics.ts';

export const createLatestSaveQueue = <T>(save: (value: T) => Promise<void>) => {
  let pending: T | undefined;
  let running: Promise<void> | null = null;

  const drain = async () => {
    while (pending !== undefined) {
      const next = pending;
      pending = undefined;
      try {
        await save(next);
      } catch (error) {
        if (pending === undefined) {
          reportAppError(error, { feature: 'persistence', operation: 'save', stage: 'queue' });
          throw error;
        }
      }
    }
  };

  return (value: T) => {
    pending = value;
    if (!running) {
      running = drain().finally(() => {
        running = null;
      });
    }
    return running;
  };
};

export const createCoalescingSaveQueue = () => {
  const pending = new Map<string, () => Promise<void>>();
  const generations = new Map<string, number>();
  let running: Promise<void> | null = null;

  const drain = async () => {
    let failure: unknown;
    while (pending.size) {
      const [key, save] = pending.entries().next().value as [string, () => Promise<void>];
      pending.delete(key);
      const generation = generations.get(key) ?? 0;
      try { await save(); } catch (error) {
        if ((generations.get(key) ?? 0) === generation) pending.set(key, save);
        failure = error;
        reportAppError(error, { feature: 'persistence', operation: 'save', stage: 'queue' });
        break;
      }
    }
    if (failure) throw failure;
  };

  const enqueue = (key: string, save: () => Promise<void>) => {
    pending.set(key, save);
    if (!running) running = drain().finally(() => { running = null; });
    return running;
  };
  return Object.assign(enqueue, { discard: (key: string) => {
    generations.set(key, (generations.get(key) ?? 0) + 1);
    return pending.delete(key);
  } });
};
