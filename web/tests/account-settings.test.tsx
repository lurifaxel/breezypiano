import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from '../app/components/account-settings';
import type { AccountData } from '../lib/account-persistence';

const mocks = vi.hoisted(() => ({
  getSupabase: vi.fn(),
  accountRevision: { current: null as string | null },
  AccountSnapshotConflictError: class AccountSnapshotConflictError extends Error {},
  carryoverDecision: null as { decision: 'carry' | 'skip'; completed: boolean } | null,
  loadAccountData: vi.fn(),
  loadAccountEntitlement: vi.fn(),
  saveAccountData: vi.fn(),
  enqueueAccountDataSave: vi.fn(),
  discardPendingAccountDataSave: vi.fn(),
  loadAccountCarryoverDecision: vi.fn(),
  chooseAccountCarryover: vi.fn(),
  completeAccountCarryover: vi.fn(),
  clearBrowserPersistence: vi.fn(),
  clearPendingAccountSnapshot: vi.fn(),
  readBrowserData: vi.fn(),
  restoreBrowserData: vi.fn(),
  readPendingAccountSnapshot: vi.fn(),
  writePendingAccountSnapshot: vi.fn(),
  countPracticeActivity: vi.fn(),
  syncPracticeActivity: vi.fn(),
  clearLocalPracticeActivity: vi.fn(),
  clearAccountPracticeActivity: vi.fn(),
  reportAppError: vi.fn(),
  logAppEvent: vi.fn(),
  posthogIdentify: vi.fn(),
  posthogReset: vi.fn(),
  posthogCapture: vi.fn(),
}));

vi.mock('posthog-js', () => ({ default: {
  __loaded: true,
  identify: mocks.posthogIdentify,
  reset: mocks.posthogReset,
  capture: mocks.posthogCapture,
} }));
vi.mock('@/lib/supabase', () => ({ getSupabase: mocks.getSupabase }));
vi.mock('@/lib/supabase-account', () => ({
  AccountSnapshotConflictError: mocks.AccountSnapshotConflictError,
  accountRevisionFor: () => mocks.accountRevision,
  chooseAccountCarryover: mocks.chooseAccountCarryover,
  completeAccountCarryover: mocks.completeAccountCarryover,
  enqueueAccountDataSave: mocks.enqueueAccountDataSave,
  discardPendingAccountDataSave: mocks.discardPendingAccountDataSave,
  loadAccountCarryoverDecision: mocks.loadAccountCarryoverDecision,
  loadAccountData: mocks.loadAccountData,
  loadAccountEntitlement: mocks.loadAccountEntitlement,
  saveAccountData: mocks.saveAccountData,
}));
vi.mock('@/lib/app-diagnostics', async (importOriginal) => ({
  ...await importOriginal<typeof import('../lib/app-diagnostics')>(),
  reportAppError: mocks.reportAppError,
}));
vi.mock('@/lib/app-logger', () => ({ logAppEvent: mocks.logAppEvent }));
vi.mock('@/lib/browser-persistence', () => ({
  clearBrowserPersistence: mocks.clearBrowserPersistence,
  clearPendingAccountSnapshot: mocks.clearPendingAccountSnapshot,
  readBrowserData: mocks.readBrowserData,
  restoreBrowserData: mocks.restoreBrowserData,
  readPendingAccountSnapshot: mocks.readPendingAccountSnapshot,
  writePendingAccountSnapshot: mocks.writePendingAccountSnapshot,
}));
vi.mock('@/lib/practice-activity-store', () => ({
  countPracticeActivity: mocks.countPracticeActivity,
  syncPracticeActivity: mocks.syncPracticeActivity,
  clearLocalPracticeActivity: mocks.clearLocalPracticeActivity,
  clearAccountPracticeActivity: mocks.clearAccountPracticeActivity,
}));
vi.mock('@/components/spotify-connection', () => ({ SpotifyConnection: () => null }));

const emptyData = (): AccountData => ({
  pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
});
const song = { id: 'song-1', title: 'Local song', artist: '', sections: [] };
const remoteChat = { id: 'remote-chat', messages: [{ id: 'message-1', content: 'Keep me' }] };

function Harness({ initial = emptyData(), onLoad = vi.fn(), onReady = vi.fn(), onChats = vi.fn(), onReset = vi.fn(), onEligibility = vi.fn(), onAccountSummaryChange = vi.fn(), onRequestSignIn = vi.fn(), onSignOut = vi.fn(async () => {}), onSignInComplete = vi.fn(), persistenceMode = 'browser' }: {
  initial?: AccountData;
  onLoad?: (data: Partial<AccountData>) => void;
  onReady?: (ready: boolean) => void;
  onChats?: (chats: unknown[]) => void;
  onReset?: () => void;
  onEligibility?: (status: 'signed-out' | 'checking' | 'allowed' | 'breezy-plan-restricted') => void;
  onAccountSummaryChange?: (summary: { signedIn: boolean; email: string; name: string; plan: string }) => void;
  onRequestSignIn?: () => void;
  onSignOut?: () => Promise<void>;
  onSignInComplete?: () => void;
  persistenceMode?: 'browser' | 'account';
}) {
  return <AccountSettings
    data={initial}
    onLoad={onLoad}
    onLoadChats={onChats}
    onReset={onReset}
    onAccountReadyChange={onReady}
    onSpotifyEligibilityChange={onEligibility}
    onAccountSummaryChange={onAccountSummaryChange}
    onRequestSignIn={onRequestSignIn}
    onSignOut={onSignOut}
    onSignInComplete={onSignInComplete}
    persistenceMode={persistenceMode}
  />;
}

type TestAuthUser = { id: string; email?: string; user_metadata?: Record<string, unknown> };

const supabase = {
  auth: {
    getUser: vi.fn(async () => ({ data: { user: null as TestAuthUser | null } })),
    onAuthStateChange: vi.fn((_callback?: (event: string, session: { user: TestAuthUser } | null) => void) => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signInWithOAuth: vi.fn(),
    signOut: vi.fn(),
  },
};

describe('ACCOUNT-050/051: account snapshot recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    supabase.auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1', email: 'pianist@example.com' } } });
    supabase.auth.onAuthStateChange.mockImplementation(() => ({ data: { subscription: { unsubscribe: vi.fn() } } }));
    mocks.getSupabase.mockReturnValue(supabase);
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'pianista' });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), chats: [remoteChat] });
    mocks.readBrowserData.mockResolvedValue(emptyData());
    mocks.restoreBrowserData.mockResolvedValue(undefined);
    mocks.readPendingAccountSnapshot.mockResolvedValue(null);
    mocks.carryoverDecision = null;
    mocks.accountRevision.current = null;
    mocks.loadAccountCarryoverDecision.mockImplementation(async () => mocks.carryoverDecision);
    mocks.chooseAccountCarryover.mockImplementation(async (_client, _userId, decision) => {
      mocks.carryoverDecision ??= { decision, completed: decision === 'skip' };
      return mocks.carryoverDecision;
    });
    mocks.completeAccountCarryover.mockImplementation(async () => {
      if (mocks.carryoverDecision) mocks.carryoverDecision.completed = true;
    });
    mocks.saveAccountData.mockImplementation(async (_client, _userId, data) => ({ ...data, accountRevision: 'revision-1' }));
    mocks.enqueueAccountDataSave.mockResolvedValue(undefined);
    mocks.clearBrowserPersistence.mockResolvedValue(undefined);
    mocks.clearPendingAccountSnapshot.mockResolvedValue(undefined);
    mocks.writePendingAccountSnapshot.mockResolvedValue(true);
    mocks.countPracticeActivity.mockResolvedValue(0);
    mocks.syncPracticeActivity.mockResolvedValue({ importedCount: 0, syncedCount: 0 });
    mocks.clearLocalPracticeActivity.mockResolvedValue(undefined);
    mocks.reportAppError.mockReturnValue('event-123');
  });

  afterEach(() => cleanup());

  it('ANALYTICS-002: identifies PostHog with the Supabase ID, email, and profile name', async () => {
    let notifyAuthState: ((event: string, session: { user: TestAuthUser } | null) => void) | undefined;
    supabase.auth.getUser.mockResolvedValue({ data: { user: {
      id: 'user-1', email: 'pianist@example.com', user_metadata: { full_name: 'Piano Player' },
    } } });
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    render(<Harness />);
    await waitFor(() => expect(mocks.posthogIdentify).toHaveBeenCalledWith('user-1', {
      email: 'pianist@example.com', name: 'Piano Player',
    }));

    await act(async () => notifyAuthState?.('SIGNED_IN', { user: {
      id: 'user-2', email: 'second@example.com', user_metadata: { name: 'Second Player' },
    } }));
    await waitFor(() => expect(mocks.posthogIdentify).toHaveBeenCalledWith('user-2', {
      email: 'second@example.com', name: 'Second Player',
    }));
  });

  it('PIA-32-SETTINGS-001/002: reports a correlated OAuth callback failure and removes its query details', async () => {
    window.sessionStorage.setItem('breezypiano-oauth-attempt', JSON.stringify({
      flowId: 'flow-123', provider: 'google', startedAt: Date.now(),
    }));
    window.history.replaceState({}, '', '/app?error=server_error&error_code=oauth_failure&error_description=Bad%20redirect%20for%20pianist%40example.com%20token%3Dprivate-token&state=private-state&keep=yes');
    mocks.reportAppError.mockReturnValue('support-123');
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    render(<Harness />);

    expect(await screen.findByText('Google sign-in failed. Reference: support-123.')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('Google sign-in failed. Reference: support-123.');
    expect(window.location.pathname).toBe('/app');
    expect(window.location.search).toBe('?keep=yes');
    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.failed', expect.objectContaining({
      provider: 'google', stage: 'oauth-callback', requestId: 'flow-123', errorCode: 'oauth_failure', oauthAttemptPresent: true,
    }), 'error');
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({
      feature: 'account', operation: 'sign-in', stage: 'oauth-callback', provider: 'google', requestId: 'flow-123', errorCode: 'oauth_failure', oauthAttemptPresent: true,
    }));
    expect(window.sessionStorage.getItem('breezypiano-oauth-attempt')).toBeNull();
    expect(window.location.href).not.toContain('private-state');
    expect(window.location.href).not.toContain('private-token');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('pianist@example.com');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('private-token');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('Bad redirect');
    const [reportedError, reportedContext] = mocks.reportAppError.mock.calls[0] as [Error, Record<string, unknown>];
    expect(reportedError.message).not.toContain('Bad redirect');
    expect(reportedContext).not.toHaveProperty('errorMessage');
  });

  it('LOG-032: marks OAuth callback errors when the attempt marker is missing', async () => {
    window.history.replaceState({}, '', '/app?error=server_error&error_code=access_denied&state=private-state');
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    render(<Harness />);

    expect(await screen.findByText('Sign-in failed. Reference: event-123.')).toBeTruthy();
    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.failed', expect.objectContaining({
      provider: 'unknown', stage: 'oauth-callback', errorCode: 'access_denied', oauthAttemptPresent: false,
    }), 'error');
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({
      feature: 'account', operation: 'sign-in', stage: 'oauth-callback', provider: 'unknown', errorCode: 'access_denied', oauthAttemptPresent: false,
    }));
    expect(window.location.search).toBe('');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('private-state');
  });

  it('ACCOUNT-083: renders a sync conflict dialog outside a hidden settings tree', async () => {
    const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    try {
      render(<div hidden><Harness /></div>);

      await screen.findByText('Account connected');
      await act(async () => {
        window.dispatchEvent(new CustomEvent('breezypiano-account-snapshot-conflict', {
          detail: { userId: 'user-1', chats: [remoteChat] },
        }));
      });

      const dialog = await screen.findByRole('dialog', { name: 'Account sync conflict' });
      expect(dialog.parentElement).toBe(document.body);
      expect(dialog.className, 'PIA-33-APPEARANCE-020').toContain('bg-background');
      expect(dialog.className, 'PIA-33-APPEARANCE-020').toContain('border-border');
      expect(screen.getByText('The saved account data changed since this device last synced. Choose which version to keep.')).toBeTruthy();
    } finally {
      if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('ACCOUNT-084: replacing an autosave conflict preserves account chats', async () => {
    const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), chats: [remoteChat], accountRevision: 'revision-2' });
    mocks.enqueueAccountDataSave.mockRejectedValueOnce(new mocks.AccountSnapshotConflictError('conflict'));
    const onChats = vi.fn();
    try {
      render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true } }} onChats={onChats} />);
      await screen.findByText('Account connected');
      fireEvent.click(await screen.findByRole('button', { name: 'Replace account with this device’s data' }));
      await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
      expect(mocks.saveAccountData.mock.calls.at(-1)?.[3]).toBe(true);
      expect(mocks.saveAccountData.mock.calls.at(-1)?.[2].chats).toEqual([remoteChat]);
      expect(onChats).toHaveBeenLastCalledWith([remoteChat]);
      expect(mocks.reportAppError).not.toHaveBeenCalled();
    } finally {
      if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('ACCOUNT-087: loading the latest account discards a conflicted pending autosave', async () => {
    const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), chats: [remoteChat], accountRevision: 'revision-2' });
    mocks.enqueueAccountDataSave.mockRejectedValueOnce(new mocks.AccountSnapshotConflictError('conflict'));
    try {
      render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true } }} />);
      await screen.findByText('Account connected');
      fireEvent.click(await screen.findByRole('button', { name: 'Use latest account data' }));
      await waitFor(() => expect(mocks.discardPendingAccountDataSave).toHaveBeenCalledWith('user-1'));
    } finally {
      if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('ACCOUNT-085: replacing a chat-save conflict writes this device’s chats', async () => {
    const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    const deviceChat = { id: 'device-chat', messages: [{ id: 'device-message', content: 'Keep my version' }] };
    try {
      render(<Harness />);
      await screen.findByText('Account connected');
      await act(async () => {
        window.dispatchEvent(new CustomEvent('breezypiano-account-snapshot-conflict', {
          detail: { userId: 'user-1', chats: [deviceChat] },
        }));
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Replace account with this device’s data' }));
      await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
      expect(mocks.saveAccountData.mock.calls.at(-1)?.[3]).toBe(false);
      expect(mocks.saveAccountData.mock.calls.at(-1)?.[2].chats).toEqual([deviceChat]);
    } finally {
      if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('ACCOUNT-088: a repeated chat-save conflict keeps the replace-this-device choice', async () => {
    const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal');
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value(this: HTMLDialogElement) { this.setAttribute('open', ''); },
    });
    const deviceChat = { id: 'device-chat-repeat', messages: [{ id: 'device-message-repeat', content: 'Keep my version' }] };
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), accountRevision: 'revision-2' });
    mocks.saveAccountData.mockRejectedValueOnce(new mocks.AccountSnapshotConflictError('conflict'));
    try {
      render(<Harness />);
      await screen.findByText('Account connected');
      await act(async () => {
        window.dispatchEvent(new CustomEvent('breezypiano-account-snapshot-conflict', {
          detail: { userId: 'user-1', chats: [deviceChat] },
        }));
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Replace account with this device’s data' }));
      await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalledTimes(1));
      fireEvent.click(await screen.findByRole('button', { name: 'Replace account with this device’s data' }));
      await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalledTimes(2));
      expect(mocks.saveAccountData.mock.calls[1]?.[3]).toBe(false);
      expect(mocks.saveAccountData.mock.calls[1]?.[2].chats).toEqual([deviceChat]);
    } finally {
      if (originalShowModal) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', originalShowModal);
      else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
    }
  });

  it('PIA-32-SETTINGS-001: correlates a successful OAuth callback with the shared account menu', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string } } | null) => void) | undefined;
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    window.sessionStorage.setItem('breezypiano-oauth-attempt', JSON.stringify({ flowId: 'flow-success', provider: 'google', startedAt: Date.now() }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onSignInComplete = vi.fn();
    render(<Harness onSignInComplete={onSignInComplete} />);

    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-1' } }));

    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.completed', expect.objectContaining({
      provider: 'google', stage: 'oauth-callback', requestId: 'flow-success',
    }));
    expect(window.sessionStorage.getItem('breezypiano-oauth-attempt')).toBeNull();
    expect(onSignInComplete).toHaveBeenCalledOnce();
  });

  it('PIA-32-SETTINGS-001: reports an expired OAuth attempt on the next app visit', async () => {
    window.sessionStorage.setItem('breezypiano-oauth-attempt', JSON.stringify({
      flowId: 'flow-expired', provider: 'google', startedAt: Date.now() - 16 * 60 * 1000,
    }));
    mocks.reportAppError.mockReturnValue('expired-123');
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    render(<Harness />);

    expect(await screen.findByText('Google sign-in expired. Try again. Reference: expired-123.')).toBeTruthy();
    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.failed', expect.objectContaining({
      provider: 'google', stage: 'oauth-timeout', requestId: 'flow-expired', errorCode: 'attempt_expired',
    }), 'error');
    expect(window.sessionStorage.getItem('breezypiano-oauth-attempt')).toBeNull();
  });

  it('ACCOUNT-072: reports sign-out errors from Account settings', async () => {
    const onSignOut = vi.fn(async () => { throw new Error('network unavailable'); });
    render(<Harness onSignOut={onSignOut} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());
    expect((await screen.findByRole('status')).textContent).toMatch(/could not log out/i);
  });

  it('SETTINGS-41: keeps account sync neutral and lets the settings view own its heading', () => {
    mocks.getSupabase.mockReturnValue(null);
    render(<AccountSettings data={emptyData()} onLoad={() => {}} onSignOut={async () => {}} showHeading={false} />);

    const card = screen.getByTestId('account-settings-card');
    expect(card.className).not.toMatch(/border|bg-white|rounded/);
    expect(screen.queryByText('Account sync')).toBeNull();
  });

  it('ACCOUNT-064: marks browser-only data below the import action with the shared warning', async () => {
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    render(<Harness initial={{ ...emptyData(), songs: [song] }} />);

    expect(await screen.findByText('Your songs and chats are stored only in this browser and are not backed up.')).toBeTruthy();
    expect(screen.getByTestId('account-backup-warning-icon').getAttribute('class')).toContain('text-red-400');
    expect(screen.queryByText(/After signing in, you can choose/)).toBeNull();
  });

  it('restores remote chats when an interrupted domain snapshot contains no chats', async () => {
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    const onChats = vi.fn();
    render(<Harness onChats={onChats} />);

    await waitFor(() => expect(onChats).toHaveBeenCalledWith([remoteChat]));
  });

  it('reports Breezy Piano plan eligibility separately from account persistence mode', async () => {
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'free' });
    const onEligibility = vi.fn();
    render(<Harness onEligibility={onEligibility} />);

    await waitFor(() => expect(onEligibility).toHaveBeenCalledWith('breezy-plan-restricted'));
  });

  it('ACCOUNT-060: sends settings sign-in requests to the shared dialog owner', () => {
    const onRequestSignIn = vi.fn();
    render(<Harness onRequestSignIn={onRequestSignIn} />);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in or create an account' }));
    expect(onRequestSignIn).toHaveBeenCalledOnce();
  });

  it('restores browser chats when an interrupted account has no remote snapshot', async () => {
    const browserChat = { id: 'browser-chat', messages: [{ id: 'message-2', content: 'Keep this too' }] };
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    mocks.loadAccountData.mockResolvedValue(null);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), chats: [browserChat] });
    const onChats = vi.fn();
    render(<Harness onChats={onChats} />);

    await waitFor(() => expect(onChats).toHaveBeenCalledWith([browserChat]));
  });

  it('ACTIVITY-010: imports anonymous activity before activating an interrupted snapshot', async () => {
    const order: string[] = [];
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'carry', completed: false });
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song] });
    mocks.countPracticeActivity.mockResolvedValue(2);
    mocks.syncPracticeActivity.mockImplementation(async () => { order.push('sync'); return { importedCount: 2, syncedCount: 2 }; });
    mocks.clearLocalPracticeActivity.mockImplementation(async () => { order.push('clear'); });
    const onReady = vi.fn((ready: boolean) => { if (ready) order.push('ready'); });
    render(<Harness onReady={onReady} />);

    await waitFor(() => expect(onReady).toHaveBeenCalledWith(true));

    expect(mocks.syncPracticeActivity).toHaveBeenCalledWith(supabase, 'user-1', true);
    expect(order).toEqual(['sync', 'ready']);
  });

  it('ACTIVITY-010: retries activity import before activating a recovered snapshot', async () => {
    let localActivityCount = 2;
    let syncAttempt = 0;
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song] });
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'carry', completed: false });
    mocks.countPracticeActivity.mockImplementation(async () => localActivityCount);
    mocks.syncPracticeActivity.mockImplementation(async () => {
      if (syncAttempt++ === 0) throw new Error('offline');
      localActivityCount = 0;
      return { importedCount: 2, syncedCount: 2 };
    });
    render(<Harness />);

    await screen.findByText(/Account sync failed\. Your browser data remains available\. Retry when connected\./);
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(localActivityCount).toBe(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Retry sync' }));

    await waitFor(() => expect(mocks.syncPracticeActivity).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: 'Sign out' });
    expect(localActivityCount).toBe(0);
  });

  it('retries carryover activation after browser cleanup initially fails', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    const operations: string[] = [];
    mocks.clearBrowserPersistence.mockImplementation(async () => {
      operations.push('clear-browser');
      if (operations.filter((operation) => operation === 'clear-browser').length === 1) {
        throw new Error('IndexedDB unavailable');
      }
    });
    mocks.completeAccountCarryover.mockImplementation(async () => {
      operations.push('complete-carryover');
      if (mocks.carryoverDecision) mocks.carryoverDecision.completed = true;
    });
    const onReady = vi.fn();
    render(<Harness onReady={onReady} />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    await screen.findByText(/Account sync failed\. Your browser data remains available\. Retry when connected\./);
    expect(operations).toEqual(['clear-browser']);
    expect(mocks.carryoverDecision).toEqual({ decision: 'carry', completed: false });
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(mocks.completeAccountCarryover).toHaveBeenCalledOnce());
    expect(operations).toEqual(['clear-browser', 'clear-browser', 'complete-carryover']);
    expect(onReady).toHaveBeenCalledWith(true);
  });

  it('SETTINGS-52/55: shows the authenticated email with spacing before Spotify', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    render(<Harness />);

    await screen.findByRole('button', { name: 'Sign out' });
    const accountEmail = await screen.findByText('pianist@example.com');
    expect(accountEmail.parentElement?.parentElement?.className).toContain('pb-3');
    expect(screen.queryByText('Your paid account is the source of truth across devices.')).toBeNull();
    expect(screen.queryByText('Account ready.')).toBeNull();
  });

  it('ACCOUNT-061: reports signed-in email and the resolved account plan to the sidebar', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    const onAccountSummaryChange = vi.fn();
    render(<Harness onAccountSummaryChange={onAccountSummaryChange} />);
    await waitFor(() => expect(onAccountSummaryChange).toHaveBeenCalledWith({ signedIn: true, email: 'pianist@example.com', name: '', plan: 'Pianista' }));
  });

  it('ACCOUNT-068: preserves the resolved plan when an authenticated auth event is unrelated', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string; email: string } }) => void) | undefined;
    mocks.loadAccountData.mockResolvedValue(null);
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onAccountSummaryChange = vi.fn();
    render(<Harness onAccountSummaryChange={onAccountSummaryChange} />);
    await waitFor(() => expect(onAccountSummaryChange).toHaveBeenCalledWith({ signedIn: true, email: 'pianist@example.com', name: '', plan: 'Pianista' }));

    await act(async () => notifyAuthState?.('USER_UPDATED', { user: { id: 'user-1', email: 'pianist@example.com' } }));

    expect(onAccountSummaryChange.mock.calls.at(-1)?.[0]).toEqual({ signedIn: true, email: 'pianist@example.com', name: '', plan: 'Pianista' });
  });

  it('ACCOUNT-066: forwards OAuth callback failures to the shared auth dialog', async () => {
    const onOAuthCallbackError = vi.fn();
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    window.history.replaceState({}, '', '/app?error=access_denied&error_description=Provider%20cancelled');
    render(<AccountSettings data={emptyData()} onLoad={() => {}} onSignOut={async () => {}} onOAuthCallbackError={onOAuthCallbackError} />);
    await waitFor(() => expect(onOAuthCallbackError).toHaveBeenCalledWith('Sign-in failed. Reference: event-123.'));
  });

  it('ACCOUNT-033: keeps newer anonymous settings when the IndexedDB copy is stale', async () => {
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), settings: { showNoteNames: false } });
    render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true } }} />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());

    expect(mocks.saveAccountData.mock.calls[0]?.[2].settings.showNoteNames).toBe(true);
  });

  it('ACTIVITY-010: keeps the import choice open when counting activity fails after selection', async () => {
    mocks.countPracticeActivity.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error('temporary storage failure'));
    render(<Harness />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    expect((await screen.findByRole('status')).textContent).toContain('Your choice is still available');
    expect(screen.getByRole('button', { name: 'Carry over data' })).toBeTruthy();
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), {
      feature: 'account', operation: 'sync', stage: 'browser-snapshot',
    });
  });

  it('ACCOUNT-052: preserves account chats when retrying a domain-only save', async () => {
    mocks.enqueueAccountDataSave.mockRejectedValueOnce(new Error('offline'));
    const { rerender } = render(<Harness />);
    await screen.findByRole('button', { name: 'Sign out' });
    rerender(<Harness initial={{ ...emptyData(), songs: [song], chats: [] }} />);

    const retry = await screen.findByRole('button', { name: 'Retry sync' }, { timeout: 3000 });
    expect(await screen.findByText(/Account sync failed\. Your latest changes are saved here\./)).toBeTruthy();
    fireEvent.click(retry);

    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
    const saved = mocks.saveAccountData.mock.calls.at(-1)?.[2] as AccountData;
    expect(saved.chats).toEqual([remoteChat]);
  });

  it('ACCOUNT-053/070: retries pending carryover cleanup after reload recovery', async () => {
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'carry', completed: false });
    mocks.clearBrowserPersistence.mockRejectedValueOnce(new Error('IndexedDB unavailable'));
    const onReady = vi.fn();
    render(<Harness onReady={onReady} />);

    const retry = await screen.findByRole('button', { name: 'Retry sync' });
    expect(mocks.clearBrowserPersistence).toHaveBeenCalledTimes(1);
    expect(mocks.completeAccountCarryover).not.toHaveBeenCalled();
    expect(mocks.clearPendingAccountSnapshot).toHaveBeenCalledWith('user-1');
    expect(mocks.writePendingAccountSnapshot).toHaveBeenCalledWith('user-1', expect.any(Object));
    expect(onReady).not.toHaveBeenCalledWith(true);
    fireEvent.click(retry);

    await waitFor(() => expect(mocks.completeAccountCarryover).toHaveBeenCalledOnce());
    await screen.findByRole('button', { name: 'Sign out' });
    expect(mocks.clearBrowserPersistence).toHaveBeenCalledTimes(2);
    expect(onReady).toHaveBeenCalledWith(true);
  });

  it('SETTINGS-24: keeps newer browser settings during carryover when IndexedDB is stale', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song], settings: { showNoteNames: false } });
    render(<Harness initial={{ ...emptyData(), songs: [song], settings: { showNoteNames: true } }} />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
    expect(mocks.saveAccountData.mock.calls.at(-1)?.[2].settings.showNoteNames).toBe(true);
  });

  it('ACCOUNT-053: keeps separate browser data during completed-choice recovery', async () => {
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    const onReady = vi.fn();
    render(<Harness onReady={onReady} />);

    await screen.findByRole('button', { name: 'Sign out' });
    expect(mocks.clearBrowserPersistence).not.toHaveBeenCalled();
    expect(onReady).toHaveBeenCalledWith(true);
    expect(mocks.completeAccountCarryover).not.toHaveBeenCalled();
  });

  it('ACCOUNT-058: ignores live account settings when deciding whether browser import is needed', async () => {
    render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true, aiVoiceEnabled: false } }} persistenceMode="account" />);

    await screen.findByRole('button', { name: 'Sign out' });
    expect(screen.queryByText('Move your browser data to your account?')).toBeNull();
  });

  it('SETTINGS-24: reloads account data without treating live settings as anonymous browser data', async () => {
    const onLoad = vi.fn();
    render(<AccountSettings data={{ ...emptyData(), settings: { showNoteNames: true, aiVoiceEnabled: false } }} onLoad={onLoad} onSignOut={async () => {}} />);

    await screen.findByRole('button', { name: 'Sign out' });

    expect(screen.queryByText('Move your browser data to your account?')).toBeNull();
    expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ chats: [remoteChat] }));
    expect(mocks.chooseAccountCarryover).toHaveBeenCalledWith(supabase, 'user-1', 'skip');
  });

  it('SETTINGS-24/62: offers one carryover choice and lets account records win conflicts', async () => {
    const browserSong = { ...song, title: 'Browser title' };
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [browserSong] });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), songs: [song] });
    const onLoad = vi.fn();
    render(<AccountSettings data={{ ...emptyData(), songs: [browserSong] }} onLoad={onLoad} onSignOut={async () => {}} />);

    await screen.findByText('Move your browser data to your account?');
    expect(screen.getByRole('button', { name: 'Carry over data' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Keep browser data separate' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /account wins|browser wins/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
    expect(mocks.saveAccountData.mock.calls.at(-1)?.[2].songs).toEqual([song]);
    expect(mocks.chooseAccountCarryover).toHaveBeenCalledWith(supabase, 'user-1', 'carry');
    await waitFor(() => expect(mocks.completeAccountCarryover).toHaveBeenCalledWith(supabase, 'user-1'));
  });

  it('ACCOUNT-070: first sign-in with no account snapshot waits for the carryover choice', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    render(<Harness initial={{ ...emptyData(), songs: [song] }} />);

    await screen.findByText('Move your browser data to your account?');
    expect(mocks.saveAccountData).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());
    expect(mocks.saveAccountData.mock.calls.at(-1)?.[2].songs).toEqual([song]);
  });

  it('ACCOUNT-078: activates carried-over memories with their reassigned sync IDs', async () => {
    const onLoad = vi.fn();
    const memories = [
      { id: 'memory-1', category: 'goal', content: 'Learn jazz', createdAt: 1 },
      { id: 'memory-1', category: 'preference', content: 'Play quietly', createdAt: 2 },
    ];
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), memories });
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'carry', completed: false });
    mocks.saveAccountData.mockResolvedValue({ memories: [{ id: 'memory-1' }, { id: 'memory-1-1' }] });
    render(<AccountSettings data={{ ...emptyData(), memories }} onLoad={onLoad} onSignOut={async () => {}} />);

    await waitFor(() => expect(onLoad).toHaveBeenCalled());
    expect(onLoad.mock.calls.at(-1)?.[0].memories.map((memory: { id: string }) => memory.id)).toEqual(['memory-1', 'memory-1-1']);
  });

  it('ACCOUNT-077: carryover activates duplicate chats and messages with normalized IDs', async () => {
    const onLoad = vi.fn();
    const onChats = vi.fn();
    const chats = [
      { id: 'chat-duplicate', name: 'First chat', messages: [{ id: 'message-duplicate', role: 'user', content: 'First message' }] },
      { id: 'chat-duplicate', name: 'Second chat', messages: [{ id: 'message-duplicate', role: 'user', content: 'Second message' }] },
    ];
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), chats });
    render(<AccountSettings data={{ ...emptyData(), chats }} onLoad={onLoad} onLoadChats={onChats} onSignOut={async () => {}} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(onChats).toHaveBeenCalled());
    const activeChats = onChats.mock.calls.at(-1)?.[0] as Array<{ id: string; name: string; messages: Array<{ id: string }> }>;
    expect(new Set(activeChats.map((chat) => chat.id)).size).toBe(3);
    expect(new Set(activeChats.flatMap((chat) => chat.messages.map((message) => message.id))).size).toBe(3);
    expect(activeChats.map((chat) => chat.name)).toContain('First chat');
    expect(activeChats.map((chat) => chat.name)).toContain('Second chat');
    expect(onLoad.mock.calls.at(-1)?.[0].chats).toEqual(activeChats);
  });

  it('ACCOUNT-078: activates interrupted snapshots with unique memory IDs before autosave', async () => {
    const onLoad = vi.fn();
    const memories = [
      { id: 'collision', category: 'goal', content: 'Learn jazz', createdAt: 1 },
      { id: 'collision', category: 'preference', content: 'Play quietly', createdAt: 2 },
    ];
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), memories });
    render(<AccountSettings data={emptyData()} onLoad={onLoad} onSignOut={async () => {}} />);

    await waitFor(() => expect(onLoad).toHaveBeenCalled());
    expect(onLoad.mock.calls.at(-1)?.[0].memories.map((memory: { id: string }) => memory.id)).toEqual(['collision', 'memory-1']);
  });

  it('ACCOUNT-070: resumes an accepted carryover without prompting again', async () => {
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'carry', completed: false });
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    render(<Harness initial={{ ...emptyData(), songs: [song] }} />);

    await screen.findByRole('button', { name: 'Sign out' });

    expect(screen.queryByText('Move your browser data to your account?')).toBeNull();
    expect(mocks.saveAccountData).toHaveBeenCalled();
    expect(mocks.completeAccountCarryover).toHaveBeenCalledWith(supabase, 'user-1');
  });

  it('SETTINGS-62: returning sign-ins keep anonymous browser data separate', async () => {
    const onLoad = vi.fn();
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    render(<AccountSettings data={emptyData()} onLoad={onLoad} onSignOut={async () => {}} />);

    await screen.findByRole('button', { name: 'Sign out' });

    expect(screen.queryByText('Move your browser data to your account?')).toBeNull();
    expect(onLoad).toHaveBeenCalledWith(expect.objectContaining({ chats: [remoteChat] }));
    expect(mocks.clearBrowserPersistence).not.toHaveBeenCalled();
    expect(mocks.saveAccountData).not.toHaveBeenCalled();
  });

  it('SETTINGS-62: sign-out restores preserved anonymous browser data', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string } } | null) => void) | undefined;
    const browser = { ...emptyData(), songs: [song] };
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    mocks.readBrowserData.mockResolvedValue(browser);
    const onLoad = vi.fn();
    const onChats = vi.fn();
    render(<AccountSettings data={emptyData()} onLoad={onLoad} onLoadChats={onChats} onSignOut={async () => {}} />);

    await screen.findByRole('button', { name: 'Sign out' });
    await act(async () => notifyAuthState?.('SIGNED_OUT', null));
    await waitFor(() => expect(onLoad).toHaveBeenCalledWith(browser));

    expect(onChats).toHaveBeenCalledWith([]);
    expect(mocks.clearBrowserPersistence).not.toHaveBeenCalled();
    expect(mocks.clearPendingAccountSnapshot).toHaveBeenCalledWith('user-1');
    expect(mocks.clearAccountPracticeActivity).toHaveBeenCalledWith('user-1');
  });

  it('ACCOUNT-081: flushes pending activity before ending the auth session', async () => {
    const order: string[] = [];
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    mocks.syncPracticeActivity.mockImplementation(async () => {
      order.push('flush');
      return { importedCount: 0, syncedCount: 1 };
    });
    const onSignOut = vi.fn(async () => { order.push('sign-out'); });
    render(<Harness onSignOut={onSignOut} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(onSignOut).toHaveBeenCalledOnce());

    expect(order).toEqual(['flush', 'sign-out']);
  });

  it('ACCOUNT-081: keeps the auth session when pending activity cannot flush', async () => {
    const onSignOut = vi.fn(async () => {});
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    mocks.syncPracticeActivity.mockRejectedValueOnce(new Error('offline'));
    render(<Harness onSignOut={onSignOut} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(await screen.findByText(/could not log out/i)).toBeTruthy();
    expect(onSignOut).not.toHaveBeenCalled();
    expect(mocks.clearAccountPracticeActivity).not.toHaveBeenCalled();
  });

  it('ACCOUNT-082: does not restore a pending snapshot after sign-out wins an autosave race', async () => {
    let rejectSave!: (error: Error) => void;
    let notifyAuthState: ((event: string, session: { user: { id: string } } | null) => void) | undefined;
    mocks.loadAccountCarryoverDecision.mockResolvedValue({ decision: 'skip', completed: true });
    mocks.enqueueAccountDataSave.mockImplementation(() => new Promise((_resolve, reject) => { rejectSave = reject; }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    render(<Harness />);
    await screen.findByRole('button', { name: 'Sign out' });
    await waitFor(() => expect(mocks.enqueueAccountDataSave).toHaveBeenCalled());

    await act(async () => notifyAuthState?.('SIGNED_OUT', null));
    await act(async () => { rejectSave(new Error('offline')); });

    expect(mocks.discardPendingAccountDataSave).toHaveBeenCalledWith('user-1');
    expect(mocks.writePendingAccountSnapshot).not.toHaveBeenCalled();
  });

  it('SETTINGS-62: skipping carryover preserves browser data and anonymous activity', async () => {
    const localActivityCount = 3;
    mocks.countPracticeActivity.mockResolvedValue(localActivityCount);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    const first = render(<Harness />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Keep browser data separate' }));
    await screen.findByRole('button', { name: 'Sign out' });
    expect(mocks.clearBrowserPersistence).not.toHaveBeenCalled();
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(localActivityCount).toBe(3);
    expect(mocks.syncPracticeActivity).not.toHaveBeenCalled();
    first.unmount();

    mocks.readBrowserData.mockResolvedValue(emptyData());
    render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true } }} persistenceMode="account" />);
    await screen.findByRole('button', { name: 'Sign out' });
    expect(screen.queryByText('Move your browser data to your account?')).toBeNull();
    expect(mocks.syncPracticeActivity).not.toHaveBeenCalled();
  });

  it('ACCOUNT-053: restores browser data when cleanup fails after accepted carryover', async () => {
    const browser = { ...emptyData(), songs: [song] };
    mocks.countPracticeActivity.mockResolvedValue(3);
    mocks.readBrowserData.mockResolvedValue(browser);
    mocks.clearBrowserPersistence.mockRejectedValueOnce(new Error('storage unavailable'));
    render(<Harness initial={browser} />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    await screen.findByText(/Account sync failed\. Your browser data remains available\. Retry when connected\./);

    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(mocks.restoreBrowserData).toHaveBeenCalledWith(expect.objectContaining(browser));
    expect(screen.getByText('Move your browser data to your account?')).toBeTruthy();
  });

  it('ACTIVITY-010: does not activate an account when local activity count fails', async () => {
    const onReady = vi.fn();
    mocks.countPracticeActivity.mockRejectedValue(new Error('temporary storage failure'));
    render(<Harness onReady={onReady} />);

    await screen.findByText(/Account sync failed\. Your browser data remains available\. Retry when connected\./);

    expect(onReady).not.toHaveBeenCalledWith(true);
    expect(mocks.clearBrowserPersistence).not.toHaveBeenCalled();
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
  });

  it('ACTIVITY-006/010: browser choice uploads local activity without clearing events added during import', async () => {
    mocks.countPracticeActivity.mockResolvedValue(2);
    render(<Harness />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    await waitFor(() => expect(mocks.syncPracticeActivity).toHaveBeenCalledWith(supabase, 'user-1', true));
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(mocks.saveAccountData).toHaveBeenCalled();
  });

  it('ACTIVITY-006/010: merge choice uploads anonymous activity', async () => {
    mocks.countPracticeActivity.mockResolvedValue(2);
    render(<Harness />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));

    await waitFor(() => expect(mocks.syncPracticeActivity).toHaveBeenCalledWith(supabase, 'user-1', true));
    expect(mocks.saveAccountData).toHaveBeenCalled();
  });

  it('ACTIVITY-010: failed activity import keeps the choice open and local events available', async () => {
    mocks.countPracticeActivity.mockResolvedValue(2);
    mocks.syncPracticeActivity.mockRejectedValueOnce(new Error('offline'));
    render(<Harness />);

    await screen.findByText('Move your browser data to your account?');
    fireEvent.click(screen.getByRole('button', { name: 'Carry over data' }));
    expect((await screen.findByRole('status')).textContent).toContain('Practice activity could not be synced. Your browser data remains available.');
    expect(mocks.saveAccountData).not.toHaveBeenCalled();
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Carry over data' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep browser data separate' }));
    await screen.findByRole('button', { name: 'Sign out' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('ACCOUNT-038/LOG-018: keeps an authenticated free account visibly signed in without reporting expected ineligibility', async () => {
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'free' });
    render(<Harness />);

    await screen.findByText('pianist@example.com');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy();
    expect(mocks.reportAppError).not.toHaveBeenCalled();
  });

  it('ACCOUNT-038/090/LOG-016/019: marks an unavailable plan and recovers account data on retry', async () => {
    mocks.loadAccountEntitlement.mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValue({ tier: 'pianista' });
    const onAccountSummaryChange = vi.fn();
    render(<Harness onAccountSummaryChange={onAccountSummaryChange} />);

    await screen.findByText('pianist@example.com');
    await screen.findByText(/Reference: event-123\./);
    expect(screen.getByRole('button', { name: 'Retry sync' })).toBeTruthy();
    expect(onAccountSummaryChange).toHaveBeenLastCalledWith(expect.objectContaining({ signedIn: true, plan: 'Plan unavailable' }));
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), {
      feature: 'account', operation: 'sync', stage: 'entitlement',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Retry sync' }));
    await waitFor(() => expect(onAccountSummaryChange).toHaveBeenLastCalledWith(expect.objectContaining({ signedIn: true, plan: 'Pianista' })));
    await waitFor(() => expect(mocks.loadAccountData).toHaveBeenCalledWith(supabase, 'user-1'));
    expect(mocks.loadAccountEntitlement).toHaveBeenCalledTimes(2);
  });

  it('ACCOUNT-090: shows Checking plan before entitlement lookup resolves', async () => {
    let finishEntitlement: ((value: { tier: string }) => void) | undefined;
    mocks.loadAccountEntitlement.mockReturnValue(new Promise((resolve) => { finishEntitlement = resolve; }));
    const onAccountSummaryChange = vi.fn();
    render(<Harness onAccountSummaryChange={onAccountSummaryChange} />);

    await waitFor(() => expect(onAccountSummaryChange).toHaveBeenLastCalledWith(expect.objectContaining({ signedIn: true, plan: 'Checking plan' })));
    finishEntitlement?.({ tier: 'pianista' });
    await screen.findByText('pianist@example.com');
  });

  it('ACCOUNT-091: keeps the current song data when an account read fails', async () => {
    mocks.loadAccountData.mockRejectedValue(new Error('temporarily unavailable'));
    const initial = { ...emptyData(), songs: [song] };
    const onLoad = vi.fn();
    render(<Harness initial={initial} onLoad={onLoad} />);

    await screen.findByText(/Account sync failed/);
    expect(onLoad).not.toHaveBeenCalled();
    expect(initial.songs).toEqual([song]);
  });

  it('ACCOUNT-091: ignores an account read that finishes after switching users', async () => {
    let finishFirstAccount: ((account: AccountData) => void) | undefined;
    let notifyAuthState: ((event: string, session: { user: { id: string; email?: string } } | null) => void) | undefined;
    mocks.loadAccountEntitlement.mockImplementation(async (_client, userId) => ({ tier: userId === 'user-1' ? 'pianista' : 'virtuoso' }));
    mocks.loadAccountData.mockImplementation((_client, userId) => userId === 'user-1'
      ? new Promise((resolve) => { finishFirstAccount = resolve; })
      : Promise.resolve({ ...emptyData(), songs: [{ ...song, id: 'user-2-song', title: 'Second account' }] }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onLoad = vi.fn();
    render(<Harness onLoad={onLoad} />);

    await waitFor(() => expect(mocks.loadAccountData).toHaveBeenCalledWith(supabase, 'user-1'));
    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-2', email: 'second@example.com' } }));
    await waitFor(() => expect(mocks.loadAccountData).toHaveBeenCalledWith(supabase, 'user-2'));
    finishFirstAccount?.({ ...emptyData(), songs: [{ ...song, id: 'private-song', title: 'First account' }] });

    await waitFor(() => expect(onLoad).toHaveBeenCalled());
    const loadedTitles = onLoad.mock.calls.flatMap(([loaded]) => loaded.songs?.map((savedSong: { title: string }) => savedSong.title) ?? []);
    expect(loadedTitles).not.toContain('First account');
    expect(loadedTitles).toContain('Second account');
  });

  it('ACCOUNT-092: ignores a carryover decision that finishes after switching accounts', async () => {
    let finishFirstChoice: ((choice: { decision: 'skip'; completed: boolean }) => void) | undefined;
    let notifyAuthState: ((event: string, session: { user: { id: string; email?: string } } | null) => void) | undefined;
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'pianista' });
    mocks.loadAccountData.mockImplementation(async (_client, userId) => ({
      ...emptyData(), songs: [{ ...song, id: `${userId}-song`, title: userId === 'user-1' ? 'First account' : 'Second account' }],
    }));
    mocks.chooseAccountCarryover.mockImplementation((_client, userId, decision) => userId === 'user-1'
      ? new Promise((resolve) => { finishFirstChoice = resolve; })
      : Promise.resolve({ decision, completed: true }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onLoad = vi.fn();
    render(<Harness onLoad={onLoad} />);

    await waitFor(() => expect(mocks.chooseAccountCarryover).toHaveBeenCalledWith(supabase, 'user-1', 'skip'));
    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-2', email: 'second@example.com' } }));
    await waitFor(() => expect(onLoad.mock.calls.flatMap(([loaded]) => loaded.songs?.map((savedSong: { title: string }) => savedSong.title) ?? [])).toContain('Second account'));
    await act(async () => finishFirstChoice?.({ decision: 'skip', completed: true }));

    const loadedTitles = onLoad.mock.calls.flatMap(([loaded]) => loaded.songs?.map((savedSong: { title: string }) => savedSong.title) ?? []);
    expect(loadedTitles).not.toContain('First account');
  });

  it('ACCOUNT-094: preserves browser library and chats when switching signed-in users in browser mode', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string; email?: string } } | null) => void) | undefined;
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'free' });
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onLoad = vi.fn();
    const onChats = vi.fn();
    const onReset = vi.fn();
    render(<Harness initial={{ ...emptyData(), songs: [song], chats: [remoteChat] }} onLoad={onLoad} onChats={onChats} onReset={onReset} />);

    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-1' } }));
    await waitFor(() => expect(mocks.loadAccountEntitlement).toHaveBeenCalledWith(supabase, 'user-1'));
    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-2' } }));
    await waitFor(() => expect(mocks.loadAccountEntitlement).toHaveBeenCalledWith(supabase, 'user-2'));

    expect(onReset).not.toHaveBeenCalled();
    expect(onLoad).not.toHaveBeenCalledWith(expect.objectContaining({ songs: [] }));
    expect(onChats).not.toHaveBeenCalledWith([]);
  });

  it('ACCOUNT-093: duplicate sign-in notifications preserve the resolved plan during an active account read', async () => {
    let finishAccount: ((account: AccountData) => void) | undefined;
    let notifyAuthState: ((event: string, session: { user: { id: string; email?: string } } | null) => void) | undefined;
    mocks.loadAccountData.mockReturnValue(new Promise((resolve) => { finishAccount = resolve; }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onAccountSummaryChange = vi.fn();
    render(<Harness onAccountSummaryChange={onAccountSummaryChange} />);

    await waitFor(() => expect(mocks.loadAccountData).toHaveBeenCalledWith(supabase, 'user-1'));
    await waitFor(() => expect(onAccountSummaryChange).toHaveBeenLastCalledWith(expect.objectContaining({ plan: 'Pianista' })));
    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-1', email: 'pianist@example.com' } }));
    expect(onAccountSummaryChange).toHaveBeenLastCalledWith(expect.objectContaining({ signedIn: true, plan: 'Pianista' }));
    finishAccount?.(emptyData());
  });

  it('ACCOUNT-055: starts only one sync when session initialization and auth notification overlap', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string } }) => void) | undefined;
    let finishEntitlement: ((value: { tier: string }) => void) | undefined;
    mocks.loadAccountEntitlement.mockReturnValue(new Promise((resolve) => { finishEntitlement = resolve; }));
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      notifyAuthState?.('SIGNED_IN', { user: { id: 'user-1' } });
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });

    render(<Harness />);
    await waitFor(() => expect(mocks.loadAccountEntitlement).toHaveBeenCalled());
    await Promise.resolve();
    await Promise.resolve();
    expect(mocks.loadAccountEntitlement).toHaveBeenCalledTimes(1);
    finishEntitlement?.({ tier: 'free' });
    await screen.findByText('pianist@example.com');
  });

  it('ACCOUNT-059: preserves Spotify eligibility on unrelated authenticated auth events', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string; email?: string } }) => void) | undefined;
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onEligibility = vi.fn();
    render(<Harness onEligibility={onEligibility} />);

    await waitFor(() => expect(onEligibility).toHaveBeenLastCalledWith('allowed'));
    await act(async () => {
      notifyAuthState?.('USER_UPDATED', { user: { id: 'user-1', email: 'updated@example.com' } });
    });

    expect(onEligibility).toHaveBeenLastCalledWith('allowed');
  });
});
