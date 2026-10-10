import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountAuthDialog } from '../components/account-auth-dialog';

const mocks = vi.hoisted(() => ({
  supabase: { auth: { signInWithOAuth: vi.fn(), signInWithOtp: vi.fn(), verifyOtp: vi.fn() } },
  logAppEvent: vi.fn(),
  reportAppError: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({ getSupabase: () => mocks.supabase }));
vi.mock('../lib/app-logger', () => ({ logAppEvent: mocks.logAppEvent }));
vi.mock('../lib/app-diagnostics', () => ({ reportAppError: mocks.reportAppError }));

afterEach(() => cleanup());
beforeEach(() => vi.clearAllMocks());

describe('ACCOUNT-060: shared account sign-in dialog', () => {
  it('offers Google and email actions with a browser-only warning icon', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue with email/i })).toBeTruthy();
    expect(screen.getByText(/songs and chats.*only.*browser.*not backed up/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /continue without an account/i })).toBeNull();
    expect(screen.getByTestId('account-backup-warning-icon')).toBeTruthy();
    const actions = [
      screen.getByRole('button', { name: /continue with google/i }),
      screen.getByRole('button', { name: /continue with email/i }),
    ];
    expect(new Set(actions.map((button) => button.className)).size).toBe(1);
    expect(actions.map((button) => button.parentElement?.tagName)).toEqual(['DIV', 'DIV']);
    expect(screen.getByTestId('google-provider-icon')).toBeTruthy();
    expect(screen.getByTestId('email-provider-icon')).toBeTruthy();
  });

  it('starts Google OAuth without logging account details', () => {
    mocks.supabase.auth.signInWithOAuth.mockResolvedValue({ error: null });
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));
    expect(mocks.supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin } });
  });

  it('opens the email entry view from the email action', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    expect(screen.getByRole('textbox', { name: /email address/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /send code/i })).toBeTruthy();
  });

  it('sends a code and verifies it before closing the dialog', async () => {
    mocks.supabase.auth.signInWithOtp.mockResolvedValue({ error: null });
    mocks.supabase.auth.verifyOtp.mockResolvedValue({ error: null });
    const onOpenChange = vi.fn();
    render(<AccountAuthDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: ' pianist@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    await waitFor(() => expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'pianist@example.com', options: { emailRedirectTo: window.location.origin } }));
    fireEvent.change(await screen.findByRole('textbox', { name: /email code/i }), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }));
    await waitFor(() => expect(mocks.supabase.auth.verifyOtp).toHaveBeenCalledWith({ email: 'pianist@example.com', token: '123456', type: 'email' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('returns to the matching sign-in choices from the email view', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.click(screen.getByRole('button', { name: /back/i }));
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue with email/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /continue without an account/i })).toBeNull();
  });
});
