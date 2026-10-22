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
  let running: Promise<void> | null = null;

  const drain = async () => {
    let failure: unknown;
    while (pending.size) {
      const [key, save] = pending.entries().next().value as [string, () => Promise<void>];
      pending.delete(key);
      try { await save(); } catch (error) {
        pending.set(key, save);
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
  return Object.assign(enqueue, { discard: (key: string) => pending.delete(key) });
};
