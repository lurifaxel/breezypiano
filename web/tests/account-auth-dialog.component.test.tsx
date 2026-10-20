import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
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
  it('offers Google and email actions without a backup warning', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue with email/i })).toBeTruthy();
    expect(screen.queryByText(/songs and chats.*only.*browser.*not backed up/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /continue without an account/i })).toBeNull();
    expect(screen.queryByTestId('account-backup-warning-icon')).toBeNull();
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
    expect(mocks.supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: `${window.location.origin}/` } });
    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.sign_in.started', expect.objectContaining({
      provider: 'google', stage: 'oauth', requestId: expect.any(String),
    }));
    expect(window.sessionStorage.getItem('breezypiano-oauth-attempt')).toContain('google');
  });

  it('ACCOUNT-067: returns preview sign-ins to the app route', async () => {
    const { accountAuthRedirectUrl } = await import('../lib/account-auth-redirect');
    expect(accountAuthRedirectUrl(new URL('https://preview.example/app?auth=1'))).toBe('https://preview.example/app?auth=1');
    expect(accountAuthRedirectUrl(new URL('https://app.breezypiano.com/'))).toBe('https://app.breezypiano.com/');
  });

  it('ACCOUNT-080: strips stale authentication callback data from the next redirect', async () => {
    const { accountAuthRedirectUrl } = await import('../lib/account-auth-redirect');
    expect(accountAuthRedirectUrl(new URL('http://localhost:3000/app?view=songs&code=old-code#access_token=old-token&refresh_token=old-refresh')))
      .toBe('http://localhost:3000/app?view=songs');
  });

  it('opens the email entry view from the email action', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    expect(screen.getByRole('textbox', { name: /email address/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /send code/i })).toBeTruthy();
    expect(screen.getByText(/new here\?.*create your free account.*returning user\?.*sign you in/i)).toBeTruthy();
  });

  it('sends a code and verifies it before closing the dialog', async () => {
    mocks.supabase.auth.signInWithOtp.mockResolvedValue({ error: null });
    mocks.supabase.auth.verifyOtp.mockResolvedValue({ error: null });
    const onOpenChange = vi.fn();
    render(<AccountAuthDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: ' pianist@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    await waitFor(() => expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'pianist@example.com', options: { emailRedirectTo: `${window.location.origin}/` } }));
    const emailInput = screen.getByRole('textbox', { name: /email address/i }) as HTMLInputElement;
    expect(emailInput.disabled).toBe(true);
    fireEvent.change(emailInput, { target: { value: 'different@example.com' } });
    fireEvent.change(await screen.findByRole('textbox', { name: /email code/i }), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: /verify code/i }));
    await waitFor(() => expect(mocks.supabase.auth.verifyOtp).toHaveBeenCalledWith({ email: 'pianist@example.com', token: '123456', type: 'email' }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('ACCOUNT-073: prevents concurrent verification requests', async () => {
    mocks.supabase.auth.signInWithOtp.mockResolvedValue({ error: null });
    let resolveVerification: ((value: { error: null }) => void) | undefined;
    mocks.supabase.auth.verifyOtp.mockImplementation(() => new Promise((resolve) => { resolveVerification = resolve; }));
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    await screen.findByRole('textbox', { name: /email code/i });
    fireEvent.change(screen.getByRole('textbox', { name: /email code/i }), { target: { value: '123456' } });

    const verifyButton = screen.getByRole('button', { name: /verify code/i });
    fireEvent.click(verifyButton);
    fireEvent.click(verifyButton);

    expect(verifyButton.hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Back' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByRole('button', { name: 'Resend code' }).hasAttribute('disabled')).toBe(true);
    expect(mocks.supabase.auth.verifyOtp).toHaveBeenCalledOnce();
    await act(async () => resolveVerification?.({ error: null }));
  });

  it('ACCOUNT-066: prevents concurrent email sends while the request is pending', async () => {
    let resolveSend: ((value: { error: null }) => void) | undefined;
    mocks.supabase.auth.signInWithOtp.mockImplementation(() => new Promise((resolve) => { resolveSend = resolve; }));
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    expect(screen.getByRole('button', { name: /send code/i }).hasAttribute('disabled')).toBe(true);
    expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledOnce();
    await act(async () => resolveSend?.({ error: null }));
  });

  it('ACCOUNT-066: disables Resend while a resend request is pending', async () => {
    mocks.supabase.auth.signInWithOtp.mockResolvedValueOnce({ error: null });
    let resolveResend: ((value: { error: null }) => void) | undefined;
    mocks.supabase.auth.signInWithOtp.mockImplementationOnce(() => new Promise((resolve) => { resolveResend = resolve; }));
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    await screen.findByRole('textbox', { name: /email code/i });
    fireEvent.click(screen.getByRole('button', { name: /resend code/i }));
    expect(screen.getByRole('button', { name: /resend code/i }).hasAttribute('disabled')).toBe(true);
    expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledTimes(2);
    await act(async () => resolveResend?.({ error: null }));
  });

  it('ACCOUNT-066: resets the email view when the dialog closes', () => {
    function Harness() {
      const [open, setOpen] = useState(true);
      return <><button type="button" onClick={() => setOpen(true)}>Open sign in</button><AccountAuthDialog open={open} onOpenChange={setOpen} /></>;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: /open sign in/i }));
    expect(screen.getByRole('button', { name: /continue with google/i })).toBeTruthy();
  });

  it('ACCOUNT-066: ignores a pending email request after its dialog has closed', async () => {
    let resolveSend: ((value: { error: null }) => void) | undefined;
    mocks.supabase.auth.signInWithOtp.mockImplementation(() => new Promise((resolve) => { resolveSend = resolve; }));
    function Harness() {
      const [open, setOpen] = useState(true);
      return <><button type="button" onClick={() => setOpen(true)}>Open sign in</button><AccountAuthDialog open={open} onOpenChange={setOpen} /></>;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: /open sign in/i }));
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    await act(async () => resolveSend?.({ error: null }));
    expect(screen.getByRole('button', { name: /send code/i })).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: /email code/i })).toBeNull();
  });

  it('ACCOUNT-066: permits a fresh send after closing while an older request remains pending', async () => {
    const pendingSends: Array<(value: { error: null }) => void> = [];
    mocks.supabase.auth.signInWithOtp.mockImplementation(() => new Promise((resolve) => { pendingSends.push(resolve); }));
    function Harness() {
      const [open, setOpen] = useState(true);
      return <><button type="button" onClick={() => setOpen(true)}>Open sign in</button><AccountAuthDialog open={open} onOpenChange={setOpen} /></>;
    }
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: /open sign in/i }));
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    fireEvent.change(screen.getByRole('textbox', { name: /email address/i }), { target: { value: 'pianist@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: /send code/i }));

    expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledTimes(2);
    await act(async () => pendingSends.forEach((resolve) => resolve({ error: null })));
  });

  it('ACCOUNT-066: displays an OAuth callback failure passed by the account lifecycle', () => {
    render(<AccountAuthDialog open initialStatus="Google sign-in failed. Reference: oauth-123." onOpenChange={() => {}} />);
    expect(screen.getByRole('status').textContent).toContain('Google sign-in failed');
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
