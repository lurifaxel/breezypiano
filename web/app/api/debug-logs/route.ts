import { appendFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  try {
    const body = await request.json() as { sessionId?: string; entries?: unknown[] };
    const session = body.sessionId?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (!session || !entries.length) return Response.json({ ok: false }, { status: 400 });
    const directory = resolve(process.env.BREEZYPIANO_GUIDE_LOG_DIR ?? 'artifacts/guide-logs');
    await mkdir(directory, { recursive: true });
    await appendFile(resolve(directory, `${session}.jsonl`), entries.map((entry) => JSON.stringify(entry)).join('\n') + '\n', 'utf8');
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
