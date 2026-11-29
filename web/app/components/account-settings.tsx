'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { TriangleAlert } from 'lucide-react';
import { browserBackupWarning } from '@/lib/account-auth-copy';
import { buildSyncSnapshot, hasImportableData, importableDataCounts, isPaidEntitlement, mergeAccountData, type AccountData } from '@/lib/account-persistence';
import { normalizeAccountChats, normalizeAccountMemoryIds } from '@/lib/account-sync';
import { browserImportableChats } from '@/lib/ai-chat';
import { clearBrowserPersistence, clearPendingAccountSnapshot, readBrowserData, readPendingAccountSnapshot, restoreBrowserData, writePendingAccountSnapshot } from '@/lib/browser-persistence';
import { getSupabase } from '@/lib/supabase';
import { captureProductAnalyticsEvent, identifyProductAnalyticsUser, isSignupCreatedDuringAttempt } from '@/lib/product-analytics';
import { AccountSnapshotConflictError, accountRevisionFor, chooseAccountCarryover, completeAccountCarryover, discardPendingAccountDataSave, enqueueAccountDataSave, loadAccountCarryoverDecision, loadAccountData, loadAccountEntitlement, saveAccountData } from '@/lib/supabase-account';
import { SpotifyConnection } from '@/components/spotify-connection';
import { clearAccountPracticeActivity, clearLocalPracticeActivity, countPracticeActivity, syncPracticeActivity } from '@/lib/practice-activity-store';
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
const emptyAccountData = (): AccountData => ({ pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} });
const providerName: Record<OAuthProvider, string> = { google: 'Google', azure: 'Microsoft', apple: 'Apple' };

const reportOAuthFailure = (attempt: OAuthAttempt | null, stage: string, errorCode: string) => {
  const provider = attempt?.provider ?? 'unknown';
  const context = {
    feature: 'account', operation: 'sign-in', stage, provider, errorCode,
    oauthAttemptPresent: Boolean(attempt),
    ...(attempt ? { requestId: attempt.flowId } : {}),
  };
  logAppEvent('account.sign_in.failed', context, 'error');
  return reportAppError(new Error(`OAuth ${stage} failed.`), context);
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
  const [accountConflict, setAccountConflict] = useState(false);
  const accountConflictDialog = useRef<HTMLDialogElement>(null);
  const supabase = getSupabase();
  const currentUserId = useRef<string | null>(null);
  const latest = useRef({ data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onReset, onOAuthCallbackError, onSignInComplete, persistenceMode });
  const failedSnapshot = useRef<{ userId: string; data: AccountData; preserveExistingChatsOnReplace?: boolean } | null>(null);
  const activeSyncs = useRef(new Set<string>());
  useEffect(() => {
    onAccountSummaryChange?.({ signedIn: Boolean(userId), email: accountEmail, name: accountName, plan: accountPlan });
  }, [accountEmail, accountName, accountPlan, onAccountSummaryChange, userId]);
  useEffect(() => {
    const onConflict = (event: Event) => {
      const detail = (event as CustomEvent<{ userId: string; chats: unknown[] }>).detail;
      if (!detail || detail.userId !== currentUserId.current) return;
      const snapshot = { ...latest.current.data, chats: detail.chats };
      failedSnapshot.current = { userId: detail.userId, data: snapshot, preserveExistingChatsOnReplace: false };
      setHasFailedSnapshot(true);
      setAccountSyncFailed(true);
      setAccountConflict(true);
      setStatus('Account data changed since this device last synced. Choose which version to keep.');
      logAppEvent('account.sync.conflict_detected', { feature: 'account', operation: 'sync', stage: 'chat-save' }, 'warn');
      void writePendingAccountSnapshot(detail.userId, buildSyncSnapshot(snapshot));
    };
    window.addEventListener('breezypiano-account-snapshot-conflict', onConflict);
    return () => window.removeEventListener('breezypiano-account-snapshot-conflict', onConflict);
  }, []);
  useEffect(() => {
    latest.current = { data, onLoad, onLoadChats, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onReset, onOAuthCallbackError, onSignInComplete, persistenceMode };
  }, [data, onAccountModeChange, onAccountReadyChange, onSpotifyEligibilityChange, onLoad, onLoadChats, onReset, onOAuthCallbackError, onSignInComplete, persistenceMode]);
  useEffect(() => {
    const dialog = accountConflictDialog.current;
    if (!dialog) return;
    if (accountConflict && !dialog.open) dialog.showModal();
    if (!accountConflict && dialog.open) dialog.close();
  }, [accountConflict]);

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
      settings: persistenceMode === 'browser'
        ? {
            ...stored.settings,
            ...Object.fromEntries(Object.keys(stored.settings)
              .filter((key) => key in current.settings)
              .map((key) => [key, current.settings[key]])),
          }
        : stored.settings,
    } satisfies AccountData;
  }, [persistenceMode]);

  const signOut = async () => {
    setSignOutError('');
    try {
      const signedOutUserId = currentUserId.current;
      if (signedOutUserId && supabase) await syncPracticeActivity(supabase, signedOutUserId);
      await onSignOut();
    } catch {
      setSignOutError('Could not log out. Please try again.');
    }
  };

  const syncLocalActivity = useCallback(async (userId: string, eventCount: number) => {
    if (eventCount > 0 && supabase) await syncPracticeActivity(supabase, userId, true);
  }, [supabase]);

  const activateAccount = useCallback(async (userId: string, account: AccountData, discardLocalActivity = true, browserBackup = account, clearBrowserData = true, afterCleanup?: () => Promise<void>) => {
    if (currentUserId.current !== userId) return;
    latest.current.onAccountModeChange?.('account');
    const restoreBrowserBackup = async () => {
      if (clearBrowserData) await restoreBrowserData(browserBackup);
    };
    try {
      if (clearBrowserData) await clearBrowserPersistence();
      if (currentUserId.current !== userId) { await restoreBrowserBackup(); return; }
      if (discardLocalActivity) await clearLocalPracticeActivity();
      if (currentUserId.current !== userId) { await restoreBrowserBackup(); return; }
      await afterCleanup?.();
      if (currentUserId.current !== userId) { await restoreBrowserBackup(); return; }
    } catch (error) {
      if (currentUserId.current !== userId) {
        if (clearBrowserData) await restoreBrowserData(browserBackup).catch((restoreError) => reportAppError(restoreError, { feature: 'account', operation: 'sync', stage: 'browser-restore' }));
        return;
      }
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
    if (currentUserId.current !== userId) return;
    setAccountSyncFailed(false);
    setStatus('');
    accountRevisionFor(userId).current = account.accountRevision ?? null;
    const activatedAccount = { ...account, chats: normalizeAccountChats(account.chats) };
    latest.current.onLoad(activatedAccount);
    latest.current.onLoadChats?.(activatedAccount.chats);
    setAccountReady(true);
    latest.current.onAccountReadyChange?.(true);
  }, []);

  const saveAndActivate = useCallback(async (id: string, account: AccountData, message: string, discardLocalActivity = true, browserBackup = account, completeCarryover = false, clearBrowserData = false, preserveExistingChats = false) => {
    if (!supabase || currentUserId.current !== id) return;
    const recordFailure = async (error: unknown) => {
      if (currentUserId.current !== id) return;
      failedSnapshot.current = { userId: id, data: account, preserveExistingChatsOnReplace: preserveExistingChats };
      setHasFailedSnapshot(true);
      setAccountSyncFailed(true);
      if (error instanceof AccountSnapshotConflictError) {
        setAccountConflict(true);
        setStatus('Account data changed since this device last synced. Choose which version to keep.');
        logAppEvent('account.sync.conflict_detected', { feature: 'account', operation: 'sync', stage: 'save' }, 'warn');
        await writePendingAccountSnapshot(id, buildSyncSnapshot(account));
        latest.current.onAccountModeChange?.('browser');
        throw error;
      }
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'save' });
      const saved = await writePendingAccountSnapshot(id, buildSyncSnapshot(account));
      latest.current.onAccountModeChange?.('browser');
      setStatus(`${saved
        ? 'Account sync failed. Your browser data remains available. Retry when connected.'
        : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.'}${reference ? ` Reference: ${reference}.` : ''}`);
      throw error;
    };
    try {
      const normalized = await saveAccountData(supabase, id, buildSyncSnapshot(account), preserveExistingChats);
      if (currentUserId.current !== id) return;
      const activatedAccount = normalized?.memories
        ? { ...account, memories: account.memories.map((memory, index) => memory && typeof memory === 'object'
          ? { ...memory, id: normalized.memories[index]?.id ?? (memory as { id?: unknown }).id }
          : memory) }
        : account;
      activatedAccount.accountRevision = normalized.accountRevision;
      failedSnapshot.current = null;
      setHasFailedSnapshot(false);
      setAccountConflict(false);
      await clearPendingAccountSnapshot(id);
      if (currentUserId.current !== id) return;
      await activateAccount(
        id, activatedAccount, discardLocalActivity, browserBackup, clearBrowserData,
        completeCarryover ? () => completeAccountCarryover(supabase, id) : undefined,
      );
      if (currentUserId.current !== id) return;
      setAccountSyncFailed(false);
      setStatus(message);
    } catch (error) {
      await recordFailure(error);
    }
  }, [activateAccount, supabase]);

  const retryFailedSnapshot = useCallback(async () => {
    const failed = failedSnapshot.current;
    if (!failed || !supabase) return;
    try {
      const [account, browser, carryover] = await Promise.all([
        loadAccountData(supabase, failed.userId),
        browserSnapshot(),
        loadAccountCarryoverDecision(supabase, failed.userId),
      ]);
      if (currentUserId.current !== failed.userId) return;
      const finishingCarryover = carryover?.decision === 'carry' && !carryover.completed;
      if (finishingCarryover) {
        await syncLocalActivity(failed.userId, browser.activityEventCount ?? 0);
        if (currentUserId.current !== failed.userId) return;
      }
      await saveAndActivate(failed.userId, { ...failed.data, chats: account?.chats ?? browser.chats }, 'Your changes were synced.', false, browser, finishingCarryover, finishingCarryover);
    } catch (error) {
      if (currentUserId.current !== failed.userId) return;
      if (error instanceof AccountSnapshotConflictError) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'retry' });
      setStatus(`Account sync retry failed. Your browser data remains available.${reference ? ` Reference: ${reference}.` : ''}`);
      throw error;
    }
  }, [browserSnapshot, saveAndActivate, supabase, syncLocalActivity]);

  const loadLatestAccountData = useCallback(async () => {
    const failed = failedSnapshot.current;
    if (!failed || !supabase) return;
    discardPendingAccountDataSave(failed.userId);
    const account = await loadAccountData(supabase, failed.userId);
    const latestAccount = account ?? emptyAccountData();
    accountRevisionFor(failed.userId).current = latestAccount.accountRevision ?? null;
    await activateAccount(failed.userId, latestAccount, false, latestAccount, false);
    if (currentUserId.current !== failed.userId) return;
    await clearPendingAccountSnapshot(failed.userId);
    failedSnapshot.current = null;
    setHasFailedSnapshot(false);
    setAccountConflict(false);
    setAccountSyncFailed(false);
    setStatus('Latest account data loaded.');
    logAppEvent('account.sync.conflict_resolved', { feature: 'account', operation: 'sync', stage: 'conflict-choice', decision: 'latest' });
  }, [activateAccount, supabase]);

  const replaceWithThisDevice = useCallback(async () => {
    const failed = failedSnapshot.current;
    if (!failed || !supabase) return;
    const latestAccount = await loadAccountData(supabase, failed.userId);
    if (currentUserId.current !== failed.userId) return;
    const preserveExistingChats = failed.preserveExistingChatsOnReplace ?? true;
    const replacement = { ...failed.data, ...(preserveExistingChats ? { chats: latestAccount?.chats ?? [] } : {}), accountRevision: latestAccount?.accountRevision ?? null };
    await saveAndActivate(failed.userId, replacement, 'This device’s data replaced the account data.', false, failed.data, false, false, preserveExistingChats);
    if (currentUserId.current !== failed.userId) return;
    setAccountConflict(false);
    logAppEvent('account.sync.conflict_resolved', { feature: 'account', operation: 'sync', stage: 'conflict-choice', decision: 'this-device' });
  }, [saveAndActivate, supabase]);

  const finishChoice = useCallback(async (choice: 'carry' | 'skip') => {
    if (!pending || !supabase) return;
    const id = pending.userId;
    let freshBrowser: AccountData;
    try {
      freshBrowser = await browserSnapshot();
      if (currentUserId.current !== id) return;
    } catch (error) {
      if (currentUserId.current !== id) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'browser-snapshot' });
      setStatus(`Browser data could not be read. Your choice is still available; try again.${reference ? ` Reference: ${reference}.` : ''}`);
      return;
    }
    let savedChoice: Awaited<ReturnType<typeof chooseAccountCarryover>>;
    try {
      savedChoice = await chooseAccountCarryover(supabase, pending.userId, choice);
      if (currentUserId.current !== id) return;
    } catch (error) {
      if (currentUserId.current !== id) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'carryover-choice' });
      setAccountSyncFailed(true);
      setStatus(`Your carryover choice could not be saved. Your browser data remains available.${reference ? ` Reference: ${reference}.` : ''}`);
      return;
    }
    const choiceResult = savedChoice;
    const selectedBrowser = freshBrowser;
    logAppEvent('account.sync.carryover_choice', { feature: 'account', operation: 'sync', stage: 'carryover-choice', decision: choiceResult.decision });
    const activateExistingChoice = async () => {
      try {
        const account = choiceResult.completed ? await loadAccountData(supabase, id) : pending.account;
        if (currentUserId.current !== id) return;
        await activateAccount(id, account ?? emptyAccountData(), false, selectedBrowser, false);
        if (currentUserId.current !== id) return;
        setPending(null);
        setStatus('Account data loaded.');
      } catch (error) {
        if (currentUserId.current !== id) return;
        const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'activate' });
        setStatus(`Account data could not be loaded. Retry the choice.${reference ? ` Reference: ${reference}.` : ''}`);
      }
    };
    const carryBrowserData = async () => {
      const selected = mergeAccountData(selectedBrowser, pending.account, 'account');
      try {
        await syncLocalActivity(id, selectedBrowser.activityEventCount ?? 0);
        if (currentUserId.current !== id) return;
      } catch (error) {
        if (currentUserId.current !== id) return;
        const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'activity-import' });
        setAccountSyncFailed(true);
        setStatus(`Practice activity could not be synced. Your browser data remains available.${reference ? ` Reference: ${reference}.` : ''}`);
        return;
      }
      try {
        await saveAndActivate(id, selected, 'Your browser data was carried over.', false, selectedBrowser, true, true);
        setPending(null);
        logAppEvent('account.sync.carryover_completed', { feature: 'account', operation: 'sync', stage: 'carryover' });
      } catch { /* saveAndActivate records the sync failure and keeps the choice open. */ }
    };
    if (choiceResult.decision === 'skip' || choiceResult.completed) return activateExistingChoice();
    return carryBrowserData();
  }, [activateAccount, browserSnapshot, pending, saveAndActivate, supabase, syncLocalActivity]);

  const loadAccount = useCallback(async (id: string) => {
    if (!supabase || activeSyncs.current.has(id)) return;
    activeSyncs.current.add(id);
    setAccountSyncFailed(false);
    setAccountConflict(false);
    setAccountPlan('Checking plan');
    let stage = 'entitlement';
    logAppEvent('account.sync.started', { feature: 'account', operation: 'sync', stage });
    const recoverInterrupted = async (interrupted: NonNullable<Awaited<ReturnType<typeof readPendingAccountSnapshot>>>) => {
      stage = 'load-account';
      const [account, browser, carryover] = await Promise.all([
        loadAccountData(supabase, id), browserSnapshot(), loadAccountCarryoverDecision(supabase, id),
      ]);
      if (currentUserId.current !== id) return;
      accountRevisionFor(id).current = account?.accountRevision ?? null;
      const memoryIds = normalizeAccountMemoryIds(interrupted.memories);
      const recovered = {
        ...interrupted,
        chats: account?.chats ?? browser.chats,
        memories: interrupted.memories.map((memory, index) => memory && typeof memory === 'object' && !Array.isArray(memory)
          ? { ...memory, id: memoryIds[index] }
          : memory),
      };
      failedSnapshot.current = { userId: id, data: recovered };
      setHasFailedSnapshot(true);
      setPaidAccount(true);
      stage = 'activity-import';
      const finishingCarryover = carryover?.decision === 'carry' && !carryover.completed;
      if (finishingCarryover) {
        await syncLocalActivity(id, browser.activityEventCount ?? 0);
        if (currentUserId.current !== id) return;
      }
      if (finishingCarryover) {
        stage = 'carryover-recovery';
        await saveAndActivate(id, recovered, 'Your browser data was carried over.', false, browser, true, true);
        logAppEvent('account.sync.carryover_completed', { feature: 'account', operation: 'sync', stage });
        return;
      }
      stage = 'activate';
      await activateAccount(id, recovered, false, browser, false);
      setStatus('Some recent changes still need to sync. Retry to finish saving them.');
      logAppEvent('account.sync.recovered', { feature: 'account', operation: 'sync', stage: 'activate' });
      return;
    };
    const loadCurrentAccount = async () => {
      stage = 'load-account';
      const [accountData, browser, carryover] = await Promise.all([
        loadAccountData(supabase, id), browserSnapshot(), loadAccountCarryoverDecision(supabase, id),
      ]);
      if (currentUserId.current !== id) return;
      const account = accountData ?? emptyAccountData();
      accountRevisionFor(id).current = account.accountRevision ?? null;
      const browserHasData = hasImportableData(browser);
      if (!carryover && browserHasData) {
        setPending({ userId: id, browser, account });
        logAppEvent('account.sync.choice_required', { feature: 'account', operation: 'sync', stage: 'carryover-choice', importableCounts: importableDataCounts(browser) });
        return;
      }
      let decision = carryover;
      if (!decision) decision = await chooseAccountCarryover(supabase, id, 'skip');
      if (currentUserId.current !== id) return;
      if (decision.decision === 'carry' && !decision.completed && browserHasData) {
        const selected = mergeAccountData(browser, account, 'account');
        stage = 'activity-import';
        await syncLocalActivity(id, browser.activityEventCount ?? 0);
        if (currentUserId.current !== id) return;
        stage = 'carryover';
        await saveAndActivate(id, selected, 'Your browser data was carried over.', false, browser, true, true);
        logAppEvent('account.sync.carryover_completed', { feature: 'account', operation: 'sync', stage });
        return;
      }
      stage = 'activate';
      await activateAccount(id, account, false, browser, false);
      setStatus('Account data loaded.');
      logAppEvent('account.sync.completed', { feature: 'account', operation: 'sync', stage: 'activate' });
    };
    const reportLoadFailure = (error: unknown) => {
      if (currentUserId.current !== id) return;
      if (error instanceof AccountSnapshotConflictError) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage });
      if (stage === 'entitlement') setAccountPlan('Plan unavailable');
      latest.current.onAccountModeChange?.('browser');
      setAccountSyncFailed(true);
      logAppEvent('account.sync.failed', { feature: 'account', operation: 'sync', stage, errorName: error instanceof Error ? error.name : 'Error' }, 'error');
      setStatus(`Account sync failed. Your browser data remains available. Retry when connected.${reference ? ` Reference: ${reference}.` : ''}`);
    };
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
      if (currentUserId.current !== id) return;
      if (interrupted) { await recoverInterrupted(interrupted); return; }
      await loadCurrentAccount();
    } catch (error) {
      reportLoadFailure(error);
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
      const reference = reportOAuthFailure(attempt, 'oauth-callback', callbackError.errorCode);
      const message = `${attempt ? `${providerName[attempt.provider]} sign-in` : 'Sign-in'} failed.${reference ? ` Reference: ${reference}.` : ''}`;
      queueMicrotask(() => {
        if (!active) return;
        setStatus(message);
        latest.current.onOAuthCallbackError?.(message);
      });
    } else if (attempt && Date.now() - attempt.startedAt > oauthAttemptMaxAgeMs) {
      clearOAuthAttempt();
      const reference = reportOAuthFailure(attempt, 'oauth-timeout', 'attempt_expired');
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
    let signupReportedFor: string | null = null;
    const reportSignup = (user: User, startedAt?: number) => {
      if (startedAt === undefined || !isSignupCreatedDuringAttempt(user.created_at, startedAt) || signupReportedFor === user.id) return;
      signupReportedFor = user.id;
      captureProductAnalyticsEvent('account_signup_completed', {
        provider: typeof user.app_metadata?.provider === 'string' ? user.app_metadata.provider : 'unknown',
      });
    };
    void supabase.auth.getUser().then(({ data: result }) => {
      if (active) {
        if (result.user) {
          reportSignup(result.user, attempt?.startedAt);
          completeOAuthAttempt();
          latest.current.onSignInComplete?.();
        }
        currentUserId.current = result.user?.id ?? null;
        const metadataName = result.user?.user_metadata?.full_name ?? result.user?.user_metadata?.name;
        const profileName = typeof metadataName === 'string' ? metadataName : null;
        identifyProductAnalyticsUser(result.user?.id ?? null, result.user?.email ?? null, profileName);
        setUserId(result.user?.id ?? null);
        setAccountEmail(result.user?.email ?? '');
        setAccountName(profileName ?? '');
        latest.current.onSpotifyEligibilityChange?.(result.user ? 'checking' : 'signed-out');
        if (result.user) void loadAccountRef.current(result.user.id);
      }
    }).catch((error: unknown) => {
      if (!active) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'session', stage: 'initialize' });
      setStatus(`Could not check your sign-in session.${reference ? ` Reference: ${reference}.` : ''}`);
    });
    const handleSignOut = (signedOutUserId: string | null) => {
      setPending(null);
      setAccountReady(false);
      failedSnapshot.current = null;
      setHasFailedSnapshot(false);
      setAccountSyncFailed(false);
      setAccountConflict(false);
      setStatus('');
      latest.current.onAccountReadyChange?.(false);
      if (signedOutUserId) {
        discardPendingAccountDataSave(signedOutUserId);
        void Promise.all([
          clearPendingAccountSnapshot(signedOutUserId),
          clearAccountPracticeActivity(signedOutUserId),
        ]).catch((error: unknown) => {
          reportAppError(error, { feature: 'account', operation: 'sign-out', stage: 'browser-cleanup' });
          logAppEvent('account.sign_out.cleanup_failed', { feature: 'account', operation: 'sign-out', stage: 'browser-cleanup' }, 'error');
        });
      }
      void readBrowserData().then((browser) => {
        if (!active || currentUserId.current !== null) return;
        latest.current.onAccountModeChange?.('browser');
        latest.current.onLoad(browser);
        latest.current.onLoadChats?.(browser.chats);
      }).catch((error: unknown) => {
        reportAppError(error, { feature: 'account', operation: 'sync', stage: 'signed-out-browser-load' });
        latest.current.onReset?.();
        latest.current.onLoadChats?.([]);
        latest.current.onAccountModeChange?.('browser');
      });
    };
    const resetForAccountSwitch = () => {
      setPending(null);
      failedSnapshot.current = null;
      setHasFailedSnapshot(false);
      setAccountSyncFailed(false);
      setAccountConflict(false);
      setStatus('');
      if (latest.current.persistenceMode === 'account') {
        latest.current.onReset?.();
        latest.current.onLoadChats?.([]);
      }
    };
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const previousUserId = currentUserId.current;
      const signedOutUserId = event === 'SIGNED_OUT' ? currentUserId.current : null;
      currentUserId.current = session?.user.id ?? null;
      const metadataName = session?.user.user_metadata?.full_name ?? session?.user.user_metadata?.name;
      const profileName = typeof metadataName === 'string' ? metadataName : null;
      identifyProductAnalyticsUser(session?.user.id ?? null, session?.user.email ?? null, profileName);
      setUserId(session?.user.id ?? null);
      setAccountEmail(session?.user.email ?? '');
      setAccountName(profileName ?? '');
      if (event === 'SIGNED_IN' && session?.user) {
        reportSignup(session.user, attempt?.startedAt);
        completeOAuthAttempt();
        latest.current.onSignInComplete?.();
      }
      if (event === 'SIGNED_IN' && session?.user) latest.current.onSpotifyEligibilityChange?.('checking');
      if (event === 'SIGNED_OUT') latest.current.onSpotifyEligibilityChange?.('signed-out');
      const switchingAccounts = event === 'SIGNED_IN' && previousUserId !== null && previousUserId !== session?.user.id;
      const resetSignedInState = event === 'SIGNED_IN' && session?.user
        && (switchingAccounts || !activeSyncs.current.has(session.user.id));
      if (event === 'SIGNED_OUT' || resetSignedInState) {
        setPaidAccount(false);
        setAccountPlan('Gratis');
        setAccountReady(false);
        latest.current.onAccountReadyChange?.(false);
      }
      if (switchingAccounts) resetForAccountSwitch();
      if (event === 'SIGNED_IN' && session?.user) void loadAccountRef.current(session.user.id);
      if (event === 'SIGNED_OUT') handleSignOut(signedOutUserId);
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
        if (currentUserId.current !== userId) return;
        failedSnapshot.current = { userId, data };
        setHasFailedSnapshot(true);
        if (error instanceof AccountSnapshotConflictError) {
          setAccountConflict(true);
          setAccountSyncFailed(true);
          setStatus('Account data changed since this device last synced. Choose which version to keep.');
          logAppEvent('account.sync.conflict_detected', { feature: 'account', operation: 'sync', stage: 'autosave' }, 'warn');
          void writePendingAccountSnapshot(userId, snapshot);
          return;
        }
        const reference = reportAppError(error, { feature: 'account', operation: 'sync', stage: 'autosave' });
        void writePendingAccountSnapshot(userId, snapshot).then((saved) => {
          setStatus(`${saved
            ? 'Account sync failed. Your latest changes are saved here. Retry when connected.'
            : 'Account sync failed, and a recovery copy could not be saved. Your existing browser data remains available.'}${reference ? ` Reference: ${reference}.` : ''}`);
        });
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [accountReady, data, pending, supabase, userId]);

  const conflictDialog = supabase && !pending && userId && paidAccount && accountConflict ? createPortal(<dialog ref={accountConflictDialog} aria-label="Account sync conflict" onCancel={(event) => event.preventDefault()} className="fixed inset-0 m-auto max-h-[calc(100%-2rem)] w-[min(32rem,calc(100%-2rem))] rounded-lg border border-border bg-background p-4 text-foreground shadow-2xl backdrop:bg-black/70"><p className="text-sm font-medium">Choose which account data to keep</p><p className="mt-1 text-xs text-muted-foreground">The saved account data changed since this device last synced. Choose which version to keep.</p><div className="mt-3 flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={() => void loadLatestAccountData().catch(() => setStatus('Could not load the latest account data. Try again.'))}>Use latest account data</Button><Button type="button" size="sm" onClick={() => void replaceWithThisDevice().catch(() => setStatus('Could not replace account data. Try again.'))}>Replace account with this device’s data</Button></div></dialog>, document.body) : null;
  const renderPaidAccount = (userId: string) => <div data-testid="account-settings-card"><div className="flex items-center justify-between gap-3 pb-3"><div><p className="font-medium">Account connected</p>{accountEmail ? <p className="mt-1 text-sm text-muted-foreground">{accountEmail}</p> : null}</div><Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button></div>{signOutError ? <output className="text-xs text-red-300">{signOutError}</output> : null}{accountSyncFailed || hasFailedSnapshot ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}{accountConflict ? conflictDialog : hasFailedSnapshot ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => { void retryFailedSnapshot().catch(() => {}); }}>Retry sync</Button> : accountSyncFailed ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void loadAccount(userId)}>Retry sync</Button> : null}<SpotifyConnection /></div>;
  const renderSignedIn = (userId: string) => <div data-testid="account-settings-card"><div className="flex items-center justify-between gap-3"><div><p className="font-medium">Signed in</p>{accountEmail ? <p className="mt-1 text-sm text-muted-foreground">{accountEmail}</p> : null}</div><Button type="button" variant="outline" size="sm" onClick={() => void signOut()}>Sign out</Button></div>{signOutError ? <output className="text-xs text-red-300">{signOutError}</output> : null}{accountSyncFailed ? <p className="mt-3 text-xs text-muted-foreground">{status}</p> : null}{accountSyncFailed ? <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => void loadAccount(userId)}>Retry sync</Button> : null}</div>;
  const renderSignedOut = () => <div data-testid="account-settings-card">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Sign in to back up your songs and chats.</p><Button type="button" variant="outline" size="sm" className="mt-4" onClick={onRequestSignIn}>Sign in or create an account</Button>{hasImportableData(data) ? <p className="mt-3 flex items-start gap-2 text-xs text-muted-foreground"><TriangleAlert data-testid="account-backup-warning-icon" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-400" />{browserBackupWarning}</p> : null}{status ? <output aria-live="polite" className="mt-3 block text-xs text-muted-foreground">{status}</output> : null}</div>;
  if (!supabase) return <div data-testid="account-settings-card">{showHeading ? <p className="font-medium">Account sync</p> : null}<p className="mt-1 text-sm text-muted-foreground">Supabase is not configured. The app is using browser-local persistence.</p></div>;
  if (pending) return <div data-testid="account-settings-card"><p className="font-medium">Move your browser data to your account?</p><p className="mt-1 text-sm text-muted-foreground">This is a one-time choice for your account. Account data wins if records conflict.</p>{status ? <output aria-live="polite" className="mt-2 block text-xs text-muted-foreground">{status}</output> : null}<div className="mt-4 flex flex-wrap gap-2"><Button type="button" onClick={() => void finishChoice('carry')}>Carry over data</Button><Button type="button" variant="outline" onClick={() => void finishChoice('skip')}>Keep browser data separate</Button></div></div>;
  if (userId && paidAccount) return renderPaidAccount(userId);
  if (userId) return renderSignedIn(userId);
  return renderSignedOut();
}
