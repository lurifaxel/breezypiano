import { hasLocalAiAccess } from '../../../../lib/server-ai-access.ts';

export function GET(request: Request) {
  return Response.json({ available: hasLocalAiAccess(request) }, {
    headers: { 'cache-control': 'no-store' },
  });
}
