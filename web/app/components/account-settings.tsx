'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { TriangleAlert } from 'lucide-react';
import { browserBackupWarning } from '@/lib/account-auth-copy';
import { buildSyncSnapshot, hasImportableData, importableDataCounts, isPaidEntitlement, mergeAccountData, type AccountData, type ImportChoice, type MergePreference } from '@/lib/account-persistence';
import { browserImportableChats } from '@/lib/ai-chat';
import { clearBrowserPersistence, clearPendingAccountSnapshot, readBrowserData, readPendingAccountSnapshot, restoreBrowserData, writePendingAccountSnapshot } from '@/lib/browser-persistence';
import { getSupabase } from '@/lib/supabase';
import { enqueueAccountDataSave, loadAccountData, loadAccountEntitlement, saveAccountData } from '@/lib/supabase-account';
import { SpotifyConnection } from '@/components/spotify-connection';
import { clearLocalPracticeActivity, countPracticeActivity, syncPracticeActivity } from '@/lib/practice-activity-store';
import { logAppEvent } from '@/lib/app-logger';
import { reportAppError } from '@/lib/app-diagnostics';
import { clearOAuthAttempt, consumeOAuthCallbackError, oauthAttemptMaxAgeMs, readOAuthAttempt, type OAuthAttempt, type OAuthProvider } from '@/lib/oauth-diagnostics';

type Props = {
  data: AccountData;
  onLoad: (data: Partial<AccountData>) => void;
  showHeading?: boolean;
  onLoadChats?: (chats: unknown[]) => void;
  onAccountModeChange?: (mode: 'browser' | 'account') => void;
  persistenceMode?: 'browser' | 'account';
  onAccountReadyChange?: (ready: boolean) => void;
  onSpotifyEligibilityChange?: (status: 'signed-out' | 'checking' | 'allowed' | 'breezy-plan-restricted') => void;
  onReset?: () => void;
  onRequestSignIn?: () => void;
  onAccountSummaryChange?: (summary: { signedIn: boolean; email: string; name: string; plan: string }) => void;
  onOAuthCallbackError?: (message: string) => void;
  onSignOut: () => Promise<void>;
  onSignInComplete?: () => void;
};

type PendingChoice = { userId: string; browser: AccountData; account: AccountData };
const labels: Record<ImportChoice, string> = { account: 'Use account data', browser: 'Use browser data', both: 'Use both' };
const providerName: Record<OAuthProvider, string> = { google: 'Google', azure: 'Microsoft', apple: 'Apple' };

const reportOAuthFailure = (attempt: OAuthAttempt | null, stage: string, errorCode: string, errorMessage: string) => {
  const provider = attempt?.provider ?? 'unknown';
  const context = {
    feature: 'account', operation: 'sign-in', stage, provider, errorCode,
    ...(attempt ? { requestId: attempt.flowId } : {}),
  };
  const reference = reportAppError(new Error(errorMessage), { ...context, errorMessage });
  logAppEvent('account.sign_in.failed', { ...context, errorMessage }, 'error');
  return reference;
};

export function AccountSettings({ data, onLoad, showHeading = true, onLoadChats, onAccountModeChange, persistenceMode = 'browser', onAccountReadyChange, onSpotifyEligibilityChange, onReset, onRequestSignIn, onAccountSummaryChange, onOAuthCallbackError, onSignOut, onSignInComplete }: Props) {
  const [accountEmail, setAccountEmail] = useState('');
  const [accountName, setAccountName] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [paidAccount, setPaidAccount] = useState(false);
  const [accountPlan, setAccountPlan] = useState('Gratis');
  const [pending, setPending] = useState<PendingChoice | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [accountSyncFailed, setAccountSyncFailed] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [status, setStatus] = useState('');
  const [hasFailedSnapshot, setHasFailedSnapshot] = useState(false);
  const supabase = getSupabase();
  const currentUserId = useRef<string | null>(null);
  const latest = useRef({ data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onReset, onOAuthCallbackError, onSignInComplete });
  const failedSnapshot = useRef<{ userId: string; data: AccountData } | null>(null);
  const activeSyncs = useRef(new Set<string>());
  useEffect(() => {
    onAccountSummaryChange?.({ signedIn: Boolean(userId), email: accountEmail, name: accountName, plan: accountPlan });
  }, [accountEmail, accountName, accountPlan, onAccountSummaryChange, userId]);
  useEffect(() => {
    latest.current = { data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onReset, onOAuthCallbackError, onSignInComplete };
  }, [data, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onLoad, onLoadChats, onReset, onOAuthCallbackError, onSignInComplete]);

  const browserSnapshot = useCallback(async () => {
    const stored = await readBrowserData();
    const activityEventCount = await countPracticeActivity();
    const current = latest.current.data;
    return {
      ...current,
      activityEventCount,
      pinnedChords: current.pinnedChords.length ? current.pinnedChords : stored.pinnedChords,
      songs: current.songs.length ? current.songs : stored.songs,
      songGroups: current.songGroups.length ? current.songGroups : stored.songGroups,
      guidedResults: current.guidedResults.length ? current.guidedResults : stored.guidedResults,
      chats: browserImportableChats(current.chats.length ? current.chats : stored.chats),
      memories: current.memories.length ? current.memories : stored.memories,
      settings: persistenceMode === 'browser' ? { ...stored.settings, ...current.settings } : stored.settings,
    } satisfies AccountData;
  }, [persistenceMode]);

  const signOut = async () => {
    setSignOutError('');
    try {
      await onSignOut();
    } catch {
      setSignOutError('Could not log out. Please try again.');
    }
  };

  const syncLocalActivity = useCallback(async (userId: string, eventCount: number) => {
    if (eventCount > 0 && supabase) await syncPracticeActivity(supabase, userId, true);
  }, [supabase]);

  const activateAccount = useCallback(async (account: AccountData, discardLocalActivity = true, browserBackup = account) => {
    latest.current.onAccountModeChange?.('account');
    try {
      await clearBrowserPersistence();
      if (discardLocalActivity) await clearLocalPracticeActivity();
    } catch (error) {
      latest.current.onAccountModeChange?.('browser');
      try {
        await restoreBrowserData(browserBackup);
      } catch (restoreError) {
        reportAppError(restoreError, { feature: 'account', operation: 'sync', stage: 'browser-restore' });
        throw new AggregateError([error, restoreError], 'Account activation and browser data recovery failed.');
      }
      setStatus('We could not finish account activation. Your browser data was restored. Try again.');
      throw error;
    }
    setAccountSyncFailed(false);
    setStatus('');
    latest.current.onLoad(account);
    latest.current.onLoadChats?.(account.chats);
    setAccountReady(true);
    latest.current.onAccountReadyChange?.(true);
  }, []);

  const saveAndActivate = useCallback(async (id: string, account: AccountData, message: string, discardLocalActivity = true, browserBackup = account) => {
    if (!supabase) return;
    try {
      await saveAccountData(supabase, id, buildSyncSnapshot(account));
      failedSnapshot.current = null;
      setHasFailedSnapshot(false);
      await clearPendingAccountSnapshot(id);
      await activateAccount(account, discardLocalActivity, browserBackup);
      setAccountSyncFailed(false);
      setStatus(message);
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'save' });
      failedSnapshot.current = { userId: id, data: account };
      setHasFailedSnapshot(true);
      setAccountSyncFailed(true);
      const saved = await writePendingAccountSnapshot(id, buildSyncSnapshot(account));
      latest.current.onAccountModeChange?.('browser');
      setStatus(`${saved
        ? 'Account sync failed. Your browser data remains available. Retry when connected.'
        : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.'}${reference ? ` Reference: ${reference}.` : ''}`);
      throw error;
    }
  }, [activateAccount, supabase]);

  const retryFailedSnapshot = useCallback(async () => {
    const failed = failedSnapshot.current;
    if (!failed || !supabase) return;
    try {
      const [account, browser] = await Promise.all([
        loadAccountData(supabase, failed.userId),
        browserSnapshot(),
      ]);
      await syncLocalActivity(failed.userId, browser.activityEventCount ?? 0);
      await saveAndActivate(failed.userId, { ...failed.data, chats: account?.chats ?? browser.chats }, 'Your changes were synced.', false, browser);
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'retry' });
      setStatus(`Account sync retry failed. Your browser data remains available.${reference ? ` Reference: ${reference}.` : ''}`);
      throw error;
    }
  }, [browserSnapshot, saveAndActivate, supabase, syncLocalActivity]);

  const finishChoice = useCallback(async (choice: ImportChoice, preference: MergePreference = 'account') => {
    if (!pending) return;
    if (choice === 'account') {
      try {
        await activateAccount(pending.account, true, pending.browser);
        setPending(null);
        setStatus('Account data loaded.');
      } catch (error) {
        const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'activate' });
        setStatus(`Account data could not be loaded. Retry the choice.${reference ? ` Reference: ${reference}.` : ''}`);
      }
      return;
    }
    let freshBrowser: AccountData;
    try {
      freshBrowser = await browserSnapshot();
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'browser-snapshot' });
      setStatus(`Browser data could not be read. Your choice is still available; try again.${reference ? ` Reference: ${reference}.` : ''}`);
      return;
    }
    const selected = choice === 'browser' ? freshBrowser : mergeAccountData(freshBrowser, pending.account, preference);
    try {
      await syncLocalActivity(pending.userId, freshBrowser.activityEventCount ?? 0);
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'activity-import' });
      setAccountSyncFailed(true);
      setStatus(`Practice activity could not be synced. Your browser data remains available.${reference ? ` Reference: ${reference}.` : ''}`);
      return;
    }
    try {
      await saveAndActivate(pending.userId, selected, choice === 'both' ? 'Your data was merged and synced.' : 'Browser data was synced to your account.', false, freshBrowser);
      setPending(null);
    } catch { /* saveAndActivate records the sync failure and keeps the choice open. */ }
  }, [activateAccount, browserSnapshot, pending, saveAndActivate, syncLocalActivity]);

  const loadAccount = useCallback(async (id: string) => {
    if (!supabase || activeSyncs.current.has(id)) return;
    activeSyncs.current.add(id);
    setAccountSyncFailed(false);
    let stage = 'entitlement';
    logAppEvent('account.sync.started', { feature: 'account', operation: 'sync', stage });
    try {
      const entitlement = await loadAccountEntitlement(supabase, id);
      if (currentUserId.current !== id) return;
      const eligible = isPaidEntitlement(entitlement);
      setPaidAccount(eligible);
      setAccountPlan(entitlement?.tier === 'virtuoso' ? 'Virtuoso' : eligible ? 'Pianista' : 'Gratis');
      latest.current.onSpotifyEligibilityChange?.(eligible ? 'allowed' : 'breezy-plan-restricted');
      if (!eligible) {
        latest.current.onAccountModeChange?.('browser');
        setAccountSyncFailed(false);
        setStatus('Account sync is available for paid accounts. Your browser data remains local.');
        logAppEvent('account.sync.not_eligible', { feature: 'account', operation: 'sync', stage: 'entitlement' });
        return;
      }
      stage = 'pending-snapshot';
      const interrupted = await readPendingAccountSnapshot(id);
      if (interrupted) {
        stage = 'load-account';
        const [account, browser] = await Promise.all([loadAccountData(supabase, id), browserSnapshot()]);
        const recovered = { ...interrupted, chats: account?.chats ?? browser.chats };
        failedSnapshot.current = { userId: id, data: recovered };
        setHasFailedSnapshot(true);
        setPaidAccount(true);
        stage = 'activity-import';
        await syncLocalActivity(id, browser.activityEventCount ?? 0);
        stage = 'activate';
        await activateAccount(recovered, false, browser);
        setStatus('Some recent changes still need to sync. Retry to finish saving them.');
        logAppEvent('account.sync.recovered', { feature: 'account', operation: 'sync', stage: 'activate' });
        return;
      }
      stage = 'load-account';
      const [account, browser] = await Promise.all([loadAccountData(supabase, id), browserSnapshot()]);
      if (account && hasImportableData(browser)) {
        setPending({ userId: id, browser, account });
        logAppEvent('account.sync.choice_required', { feature: 'account', operation: 'sync', stage: 'merge-choice', importableCounts: importableDataCounts(browser) });
        return;
      }
      if (account) {
        stage = 'activate';
        await activateAccount(account, true, browser);
        setStatus('Account data loaded.');
        logAppEvent('account.sync.completed', { feature: 'account', operation: 'sync', stage: 'activate' });
        return;
      }
      stage = 'save';
      await syncLocalActivity(id, browser.activityEventCount ?? 0);
      await saveAndActivate(id, browser, hasImportableData(browser) ? 'Browser data was synced to your account.' : 'Account ready.', false, browser);
      logAppEvent('account.sync.completed', { feature: 'account', operation: 'sync', stage: 'save' });
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage });
      latest.current.onAccountModeChange?.('browser');
      setAccountSyncFailed(true);
      logAppEvent('account.sync.failed', { feature: 'account', operation: 'sync', stage, errorName: error instanceof Error ? error.name : 'Error' }, 'error');
      setStatus(`Account sync failed. Your browser data remains available. Retry when connected.${reference ? ` Reference: ${reference}.` : ''}`);
    } finally {
      activeSyncs.current.delete(id);
    }
  }, [activateAccount, browserSnapshot, saveAndActivate, supabase, syncLocalActivity]);

  const loadAccountRef = useRef(loadAccount);
  useEffect(() => {
    loadAccountRef.current = loadAccount;
  }, [loadAccount]);

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const callbackError = consumeOAuthCallbackError();
    const attempt = readOAuthAttempt();
    if (callbackError) {
      clearOAuthAttempt();
      const reference = reportOAuthFailure(attempt, 'oauth-callback', callbackError.errorCode, callbackError.errorMessage);
      const message = `${attempt ? `${providerName[attempt.provider]} sign-in` : 'Sign-in'} failed.${reference ? ` Reference: ${reference}.` : ''}`;
      queueMicrotask(() => {
        if (!active) return;
        setStatus(message);
        latest.current.onOAuthCallbackError?.(message);
      });
    } else if (attempt && Date.now() - attempt.startedAt > oauthAttemptMaxAgeMs) {
      clearOAuthAttempt();
      const reference = reportOAuthFailure(attempt, 'oauth-timeout', 'attempt_expired', 'OAuth sign-in attempt expired.');
      const message = `${providerName[attempt.provider]} sign-in expired. Try again.${reference ? ` Reference: ${reference}.` : ''}`;
      queueMicrotask(() => {
        if (!active) return;
        setStatus(message);
        latest.current.onOAuthCallbackError?.(message);
      });
    }

    const completeOAuthAttempt = () => {
      const current = readOAuthAttempt();
      if (!current) return;
      clearOAuthAttempt();
      logAppEvent('account.sign_in.completed', {
        feature: 'account', operation: 'sign-in', stage: 'oauth-callback', provider: current.provider, requestId: current.flowId,
      });
    };
    void supabase.auth.getUser().then(({ data: result }) => {
      if (active) {
        if (result.user) {
          completeOAuthAttempt();
          latest.current.onSignInComplete?.();
        }
        currentUserId.current = result.user?.id ?? null;
        setUserId(result.user?.id ?? null);
        setAccountEmail(result.user?.email ?? '');
        const metadataName = result.user?.user_metadata?.full_name ?? result.user?.user_metadata?.name;
        setAccountName(typeof metadataName === 'string' ? metadataName : '');
        latest.current.onSpotifyEligibilityChange?.(result.user ? 'checking' : 'signed-out');
        if (result.user) void loadAccountRef.current(result.user.id);
      }
    }).catch((error: unknown) => {
      if (!active) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'session', stage: 'initialize' });
      setStatus(`Could not check your sign-in session.${reference ? ` Reference: ${reference}.` : ''}`);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      currentUserId.current = session?.user.id ?? null;
      setUserId(session?.user.id ?? null);
      setAccountEmail(session?.user.email ?? '');
      const metadataName = session?.user.user_metadata?.full_name ?? session?.user.user_metadata?.name;
      setAccountName(typeof metadataName === 'string' ? metadataName : '');
      if (event === 'SIGNED_IN' && session?.user) {
        completeOAuthAttempt();
        latest.current.onSignInComplete?.();
      }
      if (event === 'SIGNED_IN' && session?.user) latest.current.onSpotifyEligibilityChange?.('checking');
      if (event === 'SIGNED_OUT') latest.current.onSpotifyEligibilityChange?.('signed-out');
      if (event === 'SIGNED_OUT' || event === 'SIGNED_IN') {
        setPaidAccount(false);
        setAccountPlan('Gratis');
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
      }).catch((error: unknown) => {
        const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'autosave' });
        failedSnapshot.current = { userId, data };
        setHasFailedSnapshot(true);
        void writePendingAccountSnapshot(userId, snapshot).then((saved) => {
          setStatus(`${saved
            ? 'Account sync failed. Your latest changes are saved here. Retry when connected.'
            : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.'}${reference ? ` Reference: ${reference}.` : ''}`);
        });
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [accountReady, data, pending, supabase, userId]);

  if (!supabase) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Supabase is not configured. The app is using browser-local persistence.</p></div>;
  if (pending) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="font-medium">Choose where to keep your Breezy Piano data</p><p className="mt-1 text-sm text-muted-foreground">We found data in this browser and in your account. Choose which version you want to use.</p>{status ? <output aria-live="polite" className="mt-2 block text-xs text-muted-foreground">{status}</output> : null}<div className="mt-4 flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => void finishChoice('account')}>{labels.account}</Button><Button type="button" variant="outline" onClick={() => void finishChoice('browser')}>{labels.browser}</Button><Button type="button" onClick={() => void finishChoice('both', 'account')}>{labels.both} · account wins</Button><Button type="button" variant="outline" onClick={() => void finishChoice('both', 'browser')}>{labels.both} · browser wins</Button></div></div>;
  if (userId && paidAccount) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-3 pb-3"><div><p className="font-medium">Account connected</p>{accountEmail ? <p className="mt-1 text-sm text-muted-foreground">{accountEmail}</p> : null}</div><Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button></div>{signOutError ? <output className="text-xs text-red-300">{signOutError}</output> : null}{accountSyncFailed || hasFailedSnapshot ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}{hasFailedSnapshot ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { void retryFailedSnapshot().catch(() => {}); }}>Retry sync</Button> : accountSyncFailed ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void loadAccount(userId)}>Retry sync</Button> : null}<SpotifyConnection /></div>;
  if (userId) return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><div className="flex items-center justify-between gap-3"><div><p className="font-medium">Signed in</p>{accountEmail ? <p className="mt-1 text-sm text-muted-foreground">{accountEmail}</p> : null}</div><Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button></div>{signOutError ? <output className="text-xs text-red-300">{signOutError}</output> : null}{accountSyncFailed ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}{accountSyncFailed ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void loadAccount(userId)}>Retry sync</Button> : null}</div>;
  return <div data-testid="account-settings-card" className="rounded-xl border border-white/10 bg-white/[0.03] p-4">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Sign in to back up your songs and chats.</p><Button type="button" variant="outline" size="sm" className="mt-4" onClick={onRequestSignIn}>Sign in or create an account</Button>{hasImportableData(data) ? <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground"><TriangleAlert data-testid="account-backup-warning-icon" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-400" />{browserBackupWarning}</p> : null}{status ? <output aria-live="polite" className="mt-3 block text-xs text-muted-foreground">{status}</output> : null}</div>;
}
