'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { emailAuthDescription, emailAuthLabel } from '@/lib/account-auth-copy';
import { buildSyncSnapshot, hasImportableData, type AccountData } from '@/lib/account-persistence';
import { getSupabase } from '@/lib/supabase';
import { syncPracticeActivity } from '@/lib/practice-activity-store';

type Props = {
  data: AccountData;
  onLoad: (data: Partial<AccountData>) => void;
  showHeading?: boolean;
};

const readBrowserChats = () => {
  try {
    const parsed = JSON.parse(window.localStorage.getItem('breezypiano-ai-chat') ?? '{}') as { chats?: unknown[] };
    return Array.isArray(parsed.chats) ? parsed.chats : [];
  } catch { return []; }
};

export function AccountSettings({ data, onLoad, showHeading = true }: Props) {
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [chatVersion, setChatVersion] = useState(0);
  const [status, setStatus] = useState('');
  const supabase = getSupabase();

  const saveAccount = useCallback(async (id: string, snapshot: AccountData, message: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('account_data').upsert({ user_id: id, data: snapshot, updated_at: new Date().toISOString() });
    setStatus(error ? 'Account sync failed. Retry when connected.' : message);
  }, [supabase]);

  const loadAccount = useCallback(async (id: string) => {
    if (!supabase) return;
    const { data: row, error } = await supabase.from('account_data').select('data').eq('user_id', id).maybeSingle();
    if (error) { setStatus('Account sync failed. Your browser data remains available.'); return; }
    if (row?.data && hasImportableData(data) && window.confirm('Import this browser data into your account?')) {
      await saveAccount(id, buildSyncSnapshot(data), 'Browser data imported.');
      try { await syncPracticeActivity(supabase, id, true); } catch { setStatus('Activity history import failed. Retry when connected.'); }
      setAccountReady(true);
      return;
    }
    if (row?.data) {
      const remote = row.data as Partial<AccountData>;
      if (Array.isArray(remote.chats)) {
        window.localStorage.setItem('breezypiano-ai-chat', JSON.stringify({ chats: remote.chats, activeChatId: null, paneWidth: 410 }));
        window.dispatchEvent(new Event('breezypiano-account-chat-change'));
      }
      onLoad(remote);
    }
    if (!row && hasImportableData(data) && window.confirm('Import this browser data into your account?')) {
      await saveAccount(id, buildSyncSnapshot(data), 'Browser data imported.');
      try { await syncPracticeActivity(supabase, id, true); } catch { setStatus('Activity history import failed. Retry when connected.'); }
      setAccountReady(true);
      return;
    }
    try { await syncPracticeActivity(supabase, id); } catch { setStatus('Activity history sync failed. Retry when connected.'); }
    setStatus(row ? 'Account data loaded.' : 'Signed in. Your browser data is still available.');
    setAccountReady(true);
  }, [data, onLoad, saveAccount, supabase]);

  useEffect(() => {
    const refreshChats = () => setChatVersion((version) => version + 1);
    window.addEventListener('breezypiano-account-chat-updated', refreshChats);
    return () => window.removeEventListener('breezypiano-account-chat-updated', refreshChats);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getUser().then(({ data: result }) => {
      if (active) {
        setUserId(result.user?.id ?? null);
        if (result.user) void loadAccount(result.user.id);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      if (event === 'SIGNED_IN' && session?.user) void loadAccount(session.user.id);
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [loadAccount, supabase]);

  const browserChats = useMemo(() => {
    if (chatVersion < 0) return [];
    return readBrowserChats();
  }, [chatVersion]);
  const snapshot = useMemo(() => buildSyncSnapshot({ ...data, chats: browserChats }), [browserChats, data]);
  const serializedSnapshot = JSON.stringify(snapshot);
  useEffect(() => {
    if (!supabase || !userId || !accountReady) return;
    const timer = window.setTimeout(() => {
      void supabase.from('account_data').upsert({ user_id: userId, data: snapshot, updated_at: new Date().toISOString() }).then(({ error }) => {
        if (error) setStatus('Account sync failed. Retry when connected.');
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [accountReady, serializedSnapshot, snapshot, supabase, userId]);

  const signIn = async (provider: 'google' | 'azure' | 'apple') => {
    if (!supabase) return;
    setStatus('Opening sign-in…');
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
    if (error) setStatus(error.message);
  };

  const sendMagicLink = async () => {
    if (!supabase || !email.trim()) return;
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
    setStatus(error ? error.message : 'Magic link sent. Check your email.');
  };

  if (!supabase) return <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Supabase is not configured. The app is using browser-local persistence.</p></div>;
  if (userId) return <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-medium">Account connected</p><p className="mt-1 text-sm text-muted-foreground">Your non-secret data can sync across devices.</p></div><Button type="button" variant="outline" size="sm" onClick={() => void supabase.auth.signOut()}>Sign out</Button></div>{status ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}</div>;
  return <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Use the app anonymously, or sign in to sync your non-secret data.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void signIn('google')}>Google</Button><Button type="button" variant="outline" size="sm" onClick={() => void signIn('azure')}>Microsoft</Button><Button type="button" variant="outline" size="sm" onClick={() => void signIn('apple')}>Apple</Button></div><div className="mt-3 flex gap-2"><input aria-label="Email for magic link" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm" /><Button type="button" size="sm" onClick={() => void sendMagicLink()}>{emailAuthLabel}</Button></div><p className="mt-2 text-xs text-muted-foreground">{emailAuthDescription}</p>{hasImportableData(data) ? <p className="mt-3 text-xs text-muted-foreground">After signing in, you can choose whether to import this browser&apos;s data.</p> : null}{status ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}</div>;
}
