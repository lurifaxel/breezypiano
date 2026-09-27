import { appendDevLogEntries } from '../../../lib/dev-log-archive.ts';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  try {
    const body = await request.json() as { sessionId?: string; entries?: unknown[] };
    const session = body.sessionId?.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const entries = Array.isArray(body.entries) ? body.entries : [];
    if (!session || !entries.length) return Response.json({ ok: false }, { status: 400 });
    await appendDevLogEntries(entries);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
