import { createClient } from '@supabase/supabase-js';

type Access = { apiKey: string; managed: boolean; userId?: string };

const configured = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!url || !anonKey || !openAiKey) return null;
  return { url, anonKey, serviceKey, openAiKey };
};

export const matchesAiAllowlist = (user: { id: string; email?: string | null }, allowlist: string) => {
  const entries = allowlist.split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return entries.includes(user.id.toLowerCase()) || (user.email ? entries.includes(user.email.toLowerCase()) : false);
};

const unlimitedAllowlisted = (user: { id: string; email?: string | null }) =>
  matchesAiAllowlist(user, process.env.BREEZYPIANO_AI_ALLOWLIST ?? '');

export const hasLocalAiAccess = (request: Request) => {
  const hostname = new URL(request.url).hostname;
  return ['localhost', '127.0.0.1', '::1'].includes(hostname) && Boolean(process.env.OPENAI_API_KEY?.trim());
};

export const resolveAiAccess = async (request: Request, browserKey?: string): Promise<{ access?: Access; error?: Response }> => {
  const hostname = new URL(request.url).hostname;
  const localOpenAiKey = process.env.OPENAI_API_KEY?.trim();
  if (['localhost', '127.0.0.1', '::1'].includes(hostname) && localOpenAiKey) {
    return { access: { apiKey: localOpenAiKey, managed: false } };
  }
  if (browserKey?.trim()) return { access: { apiKey: browserKey.trim(), managed: false } };
  const values = configured();
  if (!values) return { error: Response.json({ error: 'Add an OpenAI API key in Settings or sign in for managed access.' }, { status: 401 }) };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: Response.json({ error: 'Sign in to use Breezy Piano AI access.' }, { status: 401 }) };
  const authClient = createClient(values.url, values.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await authClient.auth.getUser(token);
  if (error || !result.user) return { error: Response.json({ error: 'Sign in to use Breezy Piano AI access.' }, { status: 401 }) };
  if (unlimitedAllowlisted(result.user)) return { access: { apiKey: values.openAiKey, managed: true, userId: result.user.id } };
  if (!values.serviceKey) return { error: Response.json({ error: 'Managed AI access is temporarily unavailable.' }, { status: 503 }) };
  const monthlyCredits = Math.max(1, Number(process.env.BREEZYPIANO_AI_MONTHLY_CREDITS ?? 100));
  const adminClient = createClient(values.url, values.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: usageError } = await adminClient.rpc('consume_ai_credits', { p_user_id: result.user.id, p_monthly_credits: monthlyCredits, p_cost: 1 });
  if (usageError) return { error: Response.json({ error: 'Managed AI access is temporarily unavailable.' }, { status: 503 }) };
  if (allowed !== true) return { error: Response.json({ error: 'You have used this month\'s managed AI credits.' }, { status: 429 }) };
  return { access: { apiKey: values.openAiKey, managed: true, userId: result.user.id } };
};
