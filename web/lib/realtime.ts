export const REALTIME_SETUP_TIMEOUT_MS = 10_000;

export async function withRealtimeSetupTimeout<T>(promise: Promise<T>, timeoutMs = REALTIME_SETUP_TIMEOUT_MS): Promise<T> {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => reject(new Error('Real-time voice setup timed out. Check microphone access and try again.')), timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
