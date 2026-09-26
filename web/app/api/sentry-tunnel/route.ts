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

const normalizeDsn = (value: string) => {
  try {
    const dsn = new URL(value);
    if (dsn.search || dsn.hash) return null;
    return `${dsn.protocol}//${dsn.username}@${dsn.host}${dsn.pathname.replace(/\/+$/, '')}`;
  } catch {
    return null;
  }
};

export async function POST(request: Request) {
  const destination = getSentryEnvelopeUrl();
  if (!destination) return new Response(null, { status: 503 });

  try {
    const body = await request.arrayBuffer();
    const headerLine = new TextDecoder().decode(body).split('\n', 1)[0];
    let envelopeDsn: unknown;
    try {
      envelopeDsn = JSON.parse(headerLine).dsn;
    } catch {
      return new Response(null, { status: 400 });
    }
    if (typeof envelopeDsn !== 'string') return new Response(null, { status: 400 });
    if (normalizeDsn(envelopeDsn) !== normalizeDsn(process.env.SENTRY_DSN!)) {
      return new Response(null, { status: 403 });
    }

    const response = await fetch(destination, {
      method: 'POST',
      headers: { 'content-type': 'application/x-sentry-envelope' },
      body,
    });
    const headers = new Headers();
    for (const name of ['content-type', 'x-sentry-rate-limits', 'retry-after']) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { status: response.status, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
