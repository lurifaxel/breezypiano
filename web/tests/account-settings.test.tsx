import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountSettings } from '../app/components/account-settings';
import type { AccountData } from '../lib/account-persistence';

const mocks = vi.hoisted(() => ({
  getSupabase: vi.fn(),
  loadAccountData: vi.fn(),
  loadAccountEntitlement: vi.fn(),
  saveAccountData: vi.fn(),
  enqueueAccountDataSave: vi.fn(),
  clearBrowserPersistence: vi.fn(),
  clearPendingAccountSnapshot: vi.fn(),
  readBrowserData: vi.fn(),
  restoreBrowserData: vi.fn(),
  readPendingAccountSnapshot: vi.fn(),
  writePendingAccountSnapshot: vi.fn(),
  countPracticeActivity: vi.fn(),
  syncPracticeActivity: vi.fn(),
  clearLocalPracticeActivity: vi.fn(),
  reportAppError: vi.fn(),
  logAppEvent: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ getSupabase: mocks.getSupabase }));
vi.mock('@/lib/supabase-account', () => ({
  enqueueAccountDataSave: mocks.enqueueAccountDataSave,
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
}));
vi.mock('@/components/spotify-connection', () => ({ SpotifyConnection: () => null }));

const emptyData = (): AccountData => ({
  pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
});
const song = { id: 'song-1', title: 'Local song', artist: '', sections: [] };
const remoteChat = { id: 'remote-chat', messages: [{ id: 'message-1', content: 'Keep me' }] };

function Harness({ initial = emptyData(), onReady = vi.fn(), onChats = vi.fn(), onEligibility = vi.fn(), onAccountSummaryChange = vi.fn(), onRequestSignIn = vi.fn(), onSignOut = vi.fn(async () => {}), onSignInComplete = vi.fn(), persistenceMode = 'browser' }: {
  initial?: AccountData;
  onReady?: (ready: boolean) => void;
  onChats?: (chats: unknown[]) => void;
  onEligibility?: (status: 'signed-out' | 'checking' | 'allowed' | 'breezy-plan-restricted') => void;
  onAccountSummaryChange?: (summary: { signedIn: boolean; email: string; name: string; plan: string }) => void;
  onRequestSignIn?: () => void;
  onSignOut?: () => Promise<void>;
  onSignInComplete?: () => void;
  persistenceMode?: 'browser' | 'account';
}) {
  return <AccountSettings
    data={initial}
    onLoad={() => {}}
    onLoadChats={onChats}
    onAccountReadyChange={onReady}
    onSpotifyEligibilityChange={onEligibility}
    onAccountSummaryChange={onAccountSummaryChange}
    onRequestSignIn={onRequestSignIn}
    onSignOut={onSignOut}
    onSignInComplete={onSignInComplete}
    persistenceMode={persistenceMode}
  />;
}

const supabase = {
  auth: {
    getUser: vi.fn(async () => ({ data: { user: null as { id: string; email: string } | null } })),
    onAuthStateChange: vi.fn((_callback?: (event: string, session: { user: { id: string } }) => void) => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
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
    mocks.getSupabase.mockReturnValue(supabase);
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'pianista' });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), chats: [remoteChat] });
    mocks.readBrowserData.mockResolvedValue(emptyData());
    mocks.restoreBrowserData.mockResolvedValue(undefined);
    mocks.readPendingAccountSnapshot.mockResolvedValue(null);
    mocks.saveAccountData.mockResolvedValue(undefined);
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
      provider: 'google', stage: 'oauth-callback', requestId: 'flow-123', errorCode: 'oauth_failure',
    }), 'error');
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({
      feature: 'account', operation: 'sign-in', stage: 'oauth-callback', provider: 'google', requestId: 'flow-123',
    }));
    expect(window.sessionStorage.getItem('breezypiano-oauth-attempt')).toBeNull();
    expect(window.location.href).not.toContain('private-state');
    expect(window.location.href).not.toContain('private-token');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('pianist@example.com');
    expect(mocks.logAppEvent.mock.calls.flat().join(' ')).not.toContain('private-token');
  });

  it('PIA-32-SETTINGS-001: correlates OAuth start and successful callback events', async () => {
    let notifyAuthState: ((event: string, session: { user: { id: string } }) => void) | undefined;
    supabase.auth.getUser.mockResolvedValue({ data: { user: null } });
    supabase.auth.signInWithOAuth.mockResolvedValue({ error: null });
    supabase.auth.onAuthStateChange.mockImplementation((callback) => {
      notifyAuthState = callback;
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    });
    const onSignInComplete = vi.fn();
    render(<Harness onSignInComplete={onSignInComplete} />);

    fireEvent.click(screen.getByRole('button', { name: 'Google' }));
    await waitFor(() => expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.started', expect.objectContaining({
      provider: 'google', stage: 'oauth', requestId: expect.any(String),
    })));
    const attempt = JSON.parse(window.sessionStorage.getItem('breezypiano-oauth-attempt') ?? 'null') as { flowId: string };
    expect(attempt.flowId).toMatch(/^[0-9a-f-]{36}$/i);

    await act(async () => notifyAuthState?.('SIGNED_IN', { user: { id: 'user-1' } }));

    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.completed', expect.objectContaining({
      provider: 'google', stage: 'oauth-callback', requestId: attempt.flowId,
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

    expect(onSignOut).toHaveBeenCalledOnce();
    expect((await screen.findByRole('status')).textContent).toMatch(/could not log out/i);
  });

  it('SETTINGS-41: keeps account sync neutral and lets the settings view own its heading', () => {
    mocks.getSupabase.mockReturnValue(null);
    render(<AccountSettings data={emptyData()} onLoad={() => {}} onSignOut={async () => {}} showHeading={false} />);

    const card = screen.getByTestId('account-settings-card');
    expect(card.className).toContain('border-white/10');
    expect(card.className).toContain('bg-white/[0.03]');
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

  it('retries account activation after browser cleanup initially fails', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    mocks.readBrowserData.mockResolvedValue({ ...emptyData(), songs: [song] });
    mocks.clearBrowserPersistence.mockRejectedValueOnce(new Error('IndexedDB unavailable'));
    const onReady = vi.fn();
    render(<Harness onReady={onReady} />);

    const retry = await screen.findByRole('button', { name: 'Retry sync' });
    fireEvent.click(retry);

    await waitFor(() => expect(mocks.clearBrowserPersistence).toHaveBeenCalledTimes(2));
    expect(onReady).toHaveBeenCalledWith(true);
    await waitFor(() => expect(screen.queryByText('Your changes were synced.')).toBeNull());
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

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use browser data' }));
    await waitFor(() => expect(mocks.saveAccountData).toHaveBeenCalled());

    expect(mocks.saveAccountData.mock.calls[0]?.[2].settings.showNoteNames).toBe(true);
  });

  it('ACTIVITY-010: keeps the import choice open when counting activity fails after selection', async () => {
    mocks.countPracticeActivity.mockResolvedValueOnce(1).mockRejectedValueOnce(new Error('temporary storage failure'));
    render(<Harness />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use browser data' }));
    expect((await screen.findByRole('status')).textContent).toContain('Your choice is still available');
    expect(screen.getByRole('button', { name: 'Use browser data' })).toBeTruthy();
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

  it('ACCOUNT-053: retries browser cleanup before restoring readiness after reload recovery', async () => {
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    mocks.clearBrowserPersistence.mockRejectedValueOnce(new Error('IndexedDB unavailable'));
    const onReady = vi.fn();
    render(<Harness onReady={onReady} />);

    await screen.findByText(/Account sync failed\. Your browser data remains available\. Retry when connected\./);
    const retry = await screen.findByRole('button', { name: 'Retry sync' });
    expect(mocks.clearBrowserPersistence).toHaveBeenCalledTimes(1);
    expect(onReady).not.toHaveBeenCalledWith(true);
    fireEvent.click(retry);

    await waitFor(() => expect(mocks.clearBrowserPersistence).toHaveBeenCalledTimes(2));
    expect(onReady).toHaveBeenCalledWith(true);
  });

  it('ACCOUNT-058: ignores live account settings when deciding whether browser import is needed', async () => {
    render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true, aiVoiceEnabled: false } }} persistenceMode="account" />);

    await screen.findByRole('button', { name: 'Sign out' });
    expect(screen.queryByText('Choose where to keep your Breezy Piano data')).toBeNull();
  });

  it('ACTIVITY-006/010: account choice discards anonymous activity without importing it', async () => {
    let localActivityCount = 3;
    mocks.countPracticeActivity.mockImplementation(async () => localActivityCount);
    mocks.clearLocalPracticeActivity.mockImplementation(async () => { localActivityCount = 0; });
    const first = render(<Harness />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use account data' }));
    await waitFor(() => expect(mocks.clearLocalPracticeActivity).toHaveBeenCalledOnce());
    expect(mocks.syncPracticeActivity).not.toHaveBeenCalled();
    first.unmount();

    render(<Harness initial={{ ...emptyData(), settings: { showNoteNames: true } }} persistenceMode="account" />);
    await screen.findByRole('button', { name: 'Sign out' });
    expect(screen.queryByText('Choose where to keep your Breezy Piano data')).toBeNull();
    expect(mocks.syncPracticeActivity).not.toHaveBeenCalled();
  });

  it('ACTIVITY-010: keeps anonymous activity when browser cleanup fails during account choice', async () => {
    let localActivityCount = 3;
    mocks.countPracticeActivity.mockImplementation(async () => localActivityCount);
    mocks.clearLocalPracticeActivity.mockImplementation(async () => { localActivityCount = 0; });
    mocks.clearBrowserPersistence.mockRejectedValueOnce(new Error('storage unavailable'));
    render(<Harness />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use account data' }));
    await screen.findByText(/Account data could not be loaded\. Retry the choice\./);

    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(localActivityCount).toBe(3);
    expect(screen.getByText('Choose where to keep your Breezy Piano data')).toBeTruthy();
  });

  it('ACTIVITY-011: restores browser data when activity cleanup fails after account choice', async () => {
    const browser = { ...emptyData(), songs: [song], settings: { showNoteNames: true } };
    mocks.readBrowserData.mockResolvedValue(browser);
    mocks.countPracticeActivity.mockResolvedValue(3);
    mocks.clearLocalPracticeActivity.mockRejectedValueOnce(new Error('activity storage unavailable'));
    render(<Harness initial={browser} />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use account data' }));

    await waitFor(() => expect(mocks.restoreBrowserData).toHaveBeenCalledWith(expect.objectContaining(browser)));
    expect(screen.getByText('Choose where to keep your Breezy Piano data')).toBeTruthy();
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

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use browser data' }));
    await waitFor(() => expect(mocks.syncPracticeActivity).toHaveBeenCalledWith(supabase, 'user-1', true));
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(mocks.saveAccountData).toHaveBeenCalled();
  });

  it('ACTIVITY-006/010: merge choice uploads anonymous activity', async () => {
    mocks.countPracticeActivity.mockResolvedValue(2);
    render(<Harness />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use both · account wins' }));

    await waitFor(() => expect(mocks.syncPracticeActivity).toHaveBeenCalledWith(supabase, 'user-1', true));
    expect(mocks.saveAccountData).toHaveBeenCalled();
  });

  it('ACTIVITY-010: failed activity import keeps the choice open and local events available', async () => {
    mocks.countPracticeActivity.mockResolvedValue(2);
    mocks.syncPracticeActivity.mockRejectedValueOnce(new Error('offline'));
    render(<Harness />);

    await screen.findByText('Choose where to keep your Breezy Piano data');
    fireEvent.click(screen.getByRole('button', { name: 'Use browser data' }));
    expect((await screen.findByRole('status')).textContent).toContain('Practice activity could not be synced. Your browser data remains available.');
    expect(mocks.saveAccountData).not.toHaveBeenCalled();
    expect(mocks.clearLocalPracticeActivity).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Use browser data' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use account data' }));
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

  it('ACCOUNT-038/LOG-016/019: identifies a signed-in session when entitlement lookup fails and shows its reference', async () => {
    mocks.loadAccountEntitlement.mockRejectedValue(new Error('private@example.com'));
    render(<Harness />);

    await screen.findByText('pianist@example.com');
    await screen.findByText(/Reference: event-123\./);
    expect(screen.getByRole('button', { name: 'Retry sync' })).toBeTruthy();
    expect(mocks.reportAppError).toHaveBeenCalledWith(expect.any(Error), {
      feature: 'account', operation: 'sync', stage: 'entitlement',
    });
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
