import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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
  readPendingAccountSnapshot: vi.fn(),
  writePendingAccountSnapshot: vi.fn(),
  reportAppError: vi.fn(),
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
vi.mock('@/lib/browser-persistence', () => ({
  clearBrowserPersistence: mocks.clearBrowserPersistence,
  clearPendingAccountSnapshot: mocks.clearPendingAccountSnapshot,
  readBrowserData: mocks.readBrowserData,
  readPendingAccountSnapshot: mocks.readPendingAccountSnapshot,
  writePendingAccountSnapshot: mocks.writePendingAccountSnapshot,
}));
vi.mock('@/components/spotify-connection', () => ({ SpotifyConnection: () => null }));

const emptyData = (): AccountData => ({
  pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
});
const song = { id: 'song-1', title: 'Local song', artist: '', sections: [] };
const remoteChat = { id: 'remote-chat', messages: [{ id: 'message-1', content: 'Keep me' }] };

function Harness({ initial = emptyData(), onReady = vi.fn(), onChats = vi.fn() }: {
  initial?: AccountData;
  onReady?: (ready: boolean) => void;
  onChats?: (chats: unknown[]) => void;
}) {
  return <AccountSettings
    data={initial}
    onLoad={() => {}}
    onLoadChats={onChats}
    onAccountReadyChange={onReady}
  />;
}

const supabase = {
  auth: {
    getUser: vi.fn(async () => ({ data: { user: { id: 'user-1', email: 'pianist@example.com' } } })),
    onAuthStateChange: vi.fn((_callback?: (event: string, session: { user: { id: string } }) => void) => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    signOut: vi.fn(),
  },
};

describe('ACCOUNT-050/051: account snapshot recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSupabase.mockReturnValue(supabase);
    mocks.loadAccountEntitlement.mockResolvedValue({ tier: 'pianista' });
    mocks.loadAccountData.mockResolvedValue({ ...emptyData(), chats: [remoteChat] });
    mocks.readBrowserData.mockResolvedValue(emptyData());
    mocks.readPendingAccountSnapshot.mockResolvedValue(null);
    mocks.saveAccountData.mockResolvedValue(undefined);
    mocks.enqueueAccountDataSave.mockResolvedValue(undefined);
    mocks.clearBrowserPersistence.mockResolvedValue(undefined);
    mocks.clearPendingAccountSnapshot.mockResolvedValue(undefined);
    mocks.writePendingAccountSnapshot.mockResolvedValue(true);
    mocks.reportAppError.mockReturnValue('event-123');
  });

  afterEach(() => cleanup());

  it('SETTINGS-41: keeps account sync neutral and lets the settings view own its heading', () => {
    mocks.getSupabase.mockReturnValue(null);
    render(<AccountSettings data={emptyData()} onLoad={() => {}} showHeading={false} />);

    const card = screen.getByTestId('account-settings-card');
    expect(card.className).toContain('border-white/10');
    expect(card.className).toContain('bg-white/[0.03]');
    expect(screen.queryByText('Account sync')).toBeNull();
  });

  it('restores remote chats when an interrupted domain snapshot contains no chats', async () => {
    mocks.readPendingAccountSnapshot.mockResolvedValue({ ...emptyData(), songs: [song], chats: [] });
    const onChats = vi.fn();
    render(<Harness onChats={onChats} />);

    await waitFor(() => expect(onChats).toHaveBeenCalledWith([remoteChat]));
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

  it('SETTINGS-52: shows the authenticated email without routine success or explanatory text', async () => {
    mocks.loadAccountData.mockResolvedValue(null);
    render(<Harness />);

    await screen.findByRole('button', { name: 'Sign out' });
    expect(await screen.findByText('pianist@example.com')).toBeTruthy();
    expect(screen.queryByText('Your paid account is the source of truth across devices.')).toBeNull();
    expect(screen.queryByText('Account ready.')).toBeNull();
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
});
