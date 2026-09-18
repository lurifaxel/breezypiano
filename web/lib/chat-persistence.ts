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
        if (pending === undefined) throw error;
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
