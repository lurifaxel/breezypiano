import { appendFile, mkdir, readdir, readFile, stat, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const MAX_AGE_DAYS = 30;
const MAX_ARCHIVE_BYTES = 50 * 1024 * 1024;
const archiveDirectory = () => resolve(process.env.BREEZYPIANO_GUIDE_LOG_DIR ?? 'artifacts/guide-logs');
let pendingWrite = Promise.resolve();

async function appendAndPrune(entries: unknown[]) {
  const directory = archiveDirectory();
  await mkdir(directory, { recursive: true });
  const today = new Date().toISOString().slice(0, 10);
  const activePath = join(directory, `${today}.jsonl`);
  const lines = entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n';
  await appendFile(activePath, lines, 'utf8');

  const cutoff = new Date(Date.now() - MAX_AGE_DAYS * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const names = (await readdir(directory)).filter((name) => name.endsWith('.jsonl'));
  const keep: Array<{ path: string; size: number; modified: number }> = [];
  let totalSize = 0;
  for (const name of names) {
    const path = join(directory, name);
    const file = await stat(path);
    const date = /^\d{4}-\d{2}-\d{2}/.exec(name)?.[0];
    if (date ? date < cutoff : file.mtimeMs < new Date(cutoff).getTime()) {
      await unlink(path);
    } else {
      keep.push({ path, size: file.size, modified: file.mtimeMs });
      totalSize += file.size;
    }
  }

  keep.sort((left, right) => left.modified - right.modified);
  while (totalSize > MAX_ARCHIVE_BYTES && keep.length > 1) {
    const oldest = keep.shift()!;
    await unlink(oldest.path);
    totalSize -= oldest.size;
  }
  if (totalSize > MAX_ARCHIVE_BYTES) {
    const active = keep[0];
    const bytes = await readFile(active.path);
    const tail = bytes.subarray(bytes.length - MAX_ARCHIVE_BYTES);
    const firstLineEnd = tail.indexOf(10);
    await writeFile(active.path, firstLineEnd < 0 ? Buffer.alloc(0) : tail.subarray(firstLineEnd + 1));
  }
}

export function appendDevLogEntries(entries: unknown[]) {
  const next = pendingWrite.then(() => appendAndPrune(entries));
  pendingWrite = next.catch(() => undefined);
  return next;
}
