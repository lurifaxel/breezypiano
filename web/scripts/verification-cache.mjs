import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { withDirectoryLock } from './verification-lock.mjs';

export async function runCached(cachePath, task) {
  await mkdir(dirname(cachePath), { recursive: true });
  return withDirectoryLock(cachePath + '.lock', async () => {
    try {
      await readFile(cachePath);
      return { cached: true, exitCode: 0 };
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    const exitCode = await task();
    if (exitCode === 0) await writeFile(cachePath, 'passed\n');
    return { cached: false, exitCode };
  });
}
