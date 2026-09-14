import { createClient } from '@supabase/supabase-js';

type Access = { apiKey: string; managed: boolean; userId?: string };

const configured = () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!url || !anonKey || !serviceKey || !openAiKey) return null;
  return { url, anonKey, serviceKey, openAiKey };
};

const allowlisted = (user: { id: string; email?: string | null }) => {
  const entries = (process.env.PIANOPAL_AI_ALLOWLIST ?? '').split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
  return entries.includes(user.id.toLowerCase()) || (user.email ? entries.includes(user.email.toLowerCase()) : false);
};

export const resolveAiAccess = async (request: Request, browserKey?: string): Promise<{ access?: Access; error?: Response }> => {
  if (browserKey?.trim()) return { access: { apiKey: browserKey.trim(), managed: false } };
  const values = configured();
  if (!values) return { error: Response.json({ error: 'Add an OpenAI API key in Settings or sign in for managed access.' }, { status: 401 }) };
  const token = request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return { error: Response.json({ error: 'Sign in to use Pianopal AI access.' }, { status: 401 }) };
  const authClient = createClient(values.url, values.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: result, error } = await authClient.auth.getUser(token);
  if (error || !result.user || !allowlisted(result.user)) return { error: Response.json({ error: 'This account is not enabled for Pianopal AI access.' }, { status: 403 }) };
  const limit = Math.max(1, Number(process.env.PIANOPAL_AI_DAILY_LIMIT ?? 100));
  const adminClient = createClient(values.url, values.serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: allowed, error: usageError } = await adminClient.rpc('consume_ai_usage', { p_user_id: result.user.id, p_daily_limit: limit });
  if (usageError) return { error: Response.json({ error: 'Managed AI access is temporarily unavailable.' }, { status: 503 }) };
  if (allowed !== true) return { error: Response.json({ error: 'You have reached today\'s Pianopal AI limit.' }, { status: 429 }) };
  return { access: { apiKey: values.openAiKey, managed: true, userId: result.user.id } };
};
