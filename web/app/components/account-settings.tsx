'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { emailAuthDescription, emailAuthLabel } from '@/lib/account-auth-copy';
import { buildSyncSnapshot, hasImportableData, isPaidEntitlement, mergeAccountData, type AccountData, type ImportChoice, type MergePreference } from '@/lib/account-persistence';
import { clearBrowserPersistence, clearPendingAccountSnapshot, readBrowserData, readPendingAccountSnapshot, writePendingAccountSnapshot } from '@/lib/browser-persistence';
import { getSupabase } from '@/lib/supabase';
import { enqueueAccountDataSave, loadAccountData, loadAccountEntitlement, saveAccountData } from '@/lib/supabase-account';
import { SpotifyConnection } from '@/components/spotify-connection';
import { countPracticeActivity } from '@/lib/practice-activity-store';

type Props = {
  data: AccountData;
  onLoad: (data: Partial<AccountData>) => void;
  showHeading?: boolean;
  onLoadChats?: (chats: unknown[]) => void;
  onAccountModeChange?: (mode: 'browser' | 'account') => void;
  onAccountReadyChange?: (ready: boolean) => void;
  onReset?: () => void;
};

type PendingChoice = { userId: string; browser: AccountData; account: AccountData };
const labels: Record<ImportChoice, string> = { account: 'Use account data', browser: 'Use browser data', both: 'Use both' };

export function AccountSettings({ data, onLoad, showHeading = true, onLoadChats, onAccountModeChange, onAccountReadyChange, onReset }: Props) {
  const [email, setEmail] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [paidAccount, setPaidAccount] = useState(false);
  const [pending, setPending] = useState<PendingChoice | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [status, setStatus] = useState('');
  const [hasFailedSnapshot, setHasFailedSnapshot] = useState(false);
  const supabase = getSupabase();
  const latest = useRef({ data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onReset });
  const failedSnapshot = useRef<{ userId: string; data: AccountData } | null>(null);
  useEffect(() => {
    latest.current = { data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onReset };
  }, [data, onAccountModeChange, onAccountReadyChange, onLoad, onLoadChats, onReset]);

  const browserSnapshot = useCallback(async () => {
    const stored = await readBrowserData();
    const activityEventCount = await countPracticeActivity().catch(() => 0);
    const current = latest.current.data;
    return {
      ...current,
      activityEventCount,
      pinnedChords: current.pinnedChords.length ? current.pinnedChords : stored.pinnedChords,
      songs: current.songs.length ? current.songs : stored.songs,
      songGroups: current.songGroups.length ? current.songGroups : stored.songGroups,
      guidedResults: current.guidedResults.length ? current.guidedResults : stored.guidedResults,
      chats: current.chats.length ? current.chats : stored.chats,
      memories: current.memories.length ? current.memories : stored.memories,
      settings: { ...stored.settings, ...current.settings },
    } satisfies AccountData;
  }, []);

  const activateAccount = useCallback(async (account: AccountData) => {
    latest.current.onAccountModeChange?.('account');
    try {
      await clearBrowserPersistence();
    } catch (error) {
      latest.current.onAccountModeChange?.('browser');
      setStatus('We could not clear this browser\'s saved data. Your local data is unchanged. Try again.');
      throw error;
    }
    latest.current.onLoad(account);
    latest.current.onLoadChats?.(account.chats);
    setAccountReady(true);
    latest.current.onAccountReadyChange?.(true);
  }, []);

  const saveAndActivate = useCallback(async (id: string, account: AccountData, message: string) => {
    if (!supabase) return;
    try {
      await saveAccountData(supabase, id, buildSyncSnapshot(account));
      failedSnapshot.current = null;
      setHasFailedSnapshot(false);
      await clearPendingAccountSnapshot(id);
      await activateAccount(account);
      setStatus(message);
    } catch (error) {
      failedSnapshot.current = { userId: id, data: account };
      setHasFailedSnapshot(true);
      const saved = await writePendingAccountSnapshot(id, buildSyncSnapshot(account));
      latest.current.onAccountModeChange?.('browser');
      setStatus(saved
        ? 'Account sync failed. Your browser data remains available. Retry when connected.'
        : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.');
      throw error;
    }
  }, [activateAccount, supabase]);

  const retryFailedSnapshot = useCallback(async () => {
    const failed = failedSnapshot.current;
    if (!failed || !supabase) return;
    const [account, browser] = await Promise.all([
      loadAccountData(supabase, failed.userId),
      browserSnapshot(),
    ]);
    await saveAndActivate(failed.userId, { ...failed.data, chats: account?.chats ?? browser.chats }, 'Your changes were synced.');
  }, [browserSnapshot, saveAndActivate, supabase]);

  const finishChoice = useCallback(async (choice: ImportChoice, preference: MergePreference = 'account') => {
    if (!pending) return;
    if (choice === 'account') {
      try {
        await activateAccount(pending.account);
        setPending(null);
        setStatus('Account data loaded.');
      } catch { /* Keep the choice open so the user can retry. */ }
      return;
    }
    const freshBrowser = await browserSnapshot();
    const selected = choice === 'browser' ? freshBrowser : mergeAccountData(freshBrowser, pending.account, preference);
    try {
      await saveAndActivate(pending.userId, selected, choice === 'both' ? 'Your data was merged and synced.' : 'Browser data was synced to your account.');
      setPending(null);
    } catch { /* Keep the choice open so the user can retry. */ }
  }, [activateAccount, browserSnapshot, pending, saveAndActivate]);

  const loadAccount = useCallback(async (id: string) => {
    if (!supabase) return;
    try {
      const entitlement = await loadAccountEntitlement(supabase, id);
      const eligible = isPaidEntitlement(entitlement);
      setPaidAccount(eligible);
      if (!eligible) {
        latest.current.onAccountModeChange?.('browser');
        setStatus('Account sync is available for paid accounts. Your browser data remains local.');
        return;
      }
      const interrupted = await readPendingAccountSnapshot(id);
      if (interrupted) {
        const [account, browser] = await Promise.all([loadAccountData(supabase, id), browserSnapshot()]);
        const recovered = { ...interrupted, chats: account?.chats ?? browser.chats };
        failedSnapshot.current = { userId: id, data: recovered };
        setHasFailedSnapshot(true);
        setPaidAccount(true);
        await activateAccount(recovered);
        setStatus('Some recent changes still need to sync. Retry to finish saving them.');
        return;
      }
      const [account, browser] = await Promise.all([loadAccountData(supabase, id), browserSnapshot()]);
      if (account && hasImportableData(browser)) {
        setPending({ userId: id, browser, account });
        return;
      }
      if (account) {
        await activateAccount(account);
        setStatus('Account data loaded.');
        return;
      }
      await saveAndActivate(id, browser, hasImportableData(browser) ? 'Browser data was synced to your account.' : 'Account ready.');
    } catch {
      latest.current.onAccountModeChange?.('browser');
      setStatus('Account sync failed. Your browser data remains available. Retry when connected.');
    }
  }, [activateAccount, browserSnapshot, saveAndActivate, supabase]);

  const loadAccountRef = useRef(loadAccount);
  useEffect(() => {
    loadAccountRef.current = loadAccount;
  }, [loadAccount]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    void supabase.auth.getUser().then(({ data: result }) => {
      if (active) {
        setUserId(result.user?.id ?? null);
        if (result.user) void loadAccountRef.current(result.user.id);
      }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      setUserId(session?.user.id ?? null);
      if (event !== 'TOKEN_REFRESHED') {
        setPaidAccount(false);
        setAccountReady(false);
        latest.current.onAccountReadyChange?.(false);
      }
      if (event === 'SIGNED_IN' && session?.user) void loadAccountRef.current(session.user.id);
      if (event === 'SIGNED_OUT') {
        setPending(null);
        setAccountReady(false);
        latest.current.onAccountReadyChange?.(false);
        latest.current.onReset?.();
        latest.current.onLoadChats?.([]);
        void clearBrowserPersistence();
        latest.current.onAccountModeChange?.('browser');
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !userId || pending || !accountReady) return;
    const timer = window.setTimeout(() => {
      const snapshot = buildSyncSnapshot(data);
      void enqueueAccountDataSave(supabase, userId, snapshot, true).then(async () => {
        await clearPendingAccountSnapshot(userId);
        failedSnapshot.current = null;
        setHasFailedSnapshot(false);
      }).catch(() => {
        failedSnapshot.current = { userId, data };
        setHasFailedSnapshot(true);
        void writePendingAccountSnapshot(userId, snapshot).then((saved) => {
          setStatus(saved
            ? 'Account sync failed. Your latest changes are saved here. Retry when connected.'
            : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.');
        });
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [accountReady, data, pending, supabase, userId]);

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

  if (!supabase) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Supabase is not configured. The app is using browser-local persistence.</p></div>;
  if (pending) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="font-medium">Choose where to keep your Breezy Piano data</p><p className="mt-1 text-sm text-muted-foreground">We found data in this browser and in your account. Choose which version you want to use.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void finishChoice('account')}>{labels.account}</Button><Button type="button" variant="outline" onClick={() => void finishChoice('browser')}>{labels.browser}</Button><Button type="button" onClick={() => void finishChoice('both', 'account')}>{labels.both} · account wins</Button><Button type="button" variant="outline" onClick={() => void finishChoice('both', 'browser')}>{labels.both} · browser wins</Button></div></div>;
  if (userId && paidAccount) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-medium">Account connected</p><p className="mt-1 text-sm text-muted-foreground">Your paid account is the source of truth across devices.</p></div><Button type="button" variant="outline" size="sm" onClick={() => void supabase.auth.signOut()}>Sign out</Button></div>{status ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}{hasFailedSnapshot ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { void retryFailedSnapshot().catch(() => {}); }}>Retry sync</Button> : null}<SpotifyConnection /></div>;
  return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Use the app anonymously, or sign in to sync your paid account data.</p><div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void signIn('google')}>Google</Button><Button type="button" variant="outline" size="sm" onClick={() => void signIn('azure')}>Microsoft</Button><Button type="button" variant="outline" size="sm" onClick={() => void signIn('apple')}>Apple</Button></div><div className="mt-3 flex gap-2"><input aria-label="Email for magic link" type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="h-9 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm" /><Button type="button" size="sm" onClick={() => void sendMagicLink()}>{emailAuthLabel}</Button></div><p className="mt-2 text-xs text-muted-foreground">{emailAuthDescription}</p>{hasImportableData(data) ? <p className="mt-3 text-xs text-muted-foreground">After signing in, you can choose how to combine this browser&apos;s data with your account.</p> : null}{status ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}</div>;
}
