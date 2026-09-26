const getSentryEnvelopeUrl = () => {
  const value = process.env.SENTRY_DSN;
  if (!value) return null;

  try {
    const dsn = new URL(value);
    const parts = dsn.pathname.split('/').filter(Boolean);
    const projectId = parts.pop();
    if (dsn.protocol !== 'https:' || !dsn.username || !projectId) return null;
    const prefix = parts.length ? `/${parts.join('/')}` : '';
    return new URL(`${prefix}/api/${encodeURIComponent(projectId)}/envelope/`, dsn.origin);
  } catch {
    return null;
  }
};

export async function POST(request: Request) {
  const destination = getSentryEnvelopeUrl();
  if (!destination) return new Response(null, { status: 503 });

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.startsWith('application/x-sentry-envelope')) {
    return new Response(null, { status: 415 });
  }

  try {
    const response = await fetch(destination, {
      method: 'POST',
      headers: { 'content-type': contentType },
      body: await request.arrayBuffer(),
    });
    const headers = new Headers();
    const responseType = response.headers.get('content-type');
    if (responseType) headers.set('content-type', responseType);
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
