import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

export async function withDirectoryLock(lockPath, task, { timeoutMs = 120_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    try {
      await mkdir(lockPath);
      await writeFile(lockPath + '/pid', String(process.pid));
      try {
        return await task();
      } finally {
        await rm(lockPath, { recursive: true, force: true });
      }
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      let owner;
      try {
        owner = Number(await readFile(lockPath + '/pid', 'utf8'));
      } catch (readError) {
        if (readError.code !== 'ENOENT') throw readError;
      }
      if (owner && !isProcessAlive(owner)) await rm(lockPath, { recursive: true, force: true });
      else if (Date.now() >= deadline) throw new Error('Timed out waiting for verification lock: ' + lockPath);
      else await delay(50);
    }
  }
}

function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== 'ESRCH';
  }
}
