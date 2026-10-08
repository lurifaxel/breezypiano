import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountAuthDialog } from '../components/account-auth-dialog';

const mocks = vi.hoisted(() => ({
  supabase: { auth: { signInWithOAuth: vi.fn(), signInWithOtp: vi.fn() } },
  logAppEvent: vi.fn(),
  reportAppError: vi.fn(),
}));

vi.mock('../lib/supabase', () => ({ getSupabase: () => mocks.supabase }));
vi.mock('../lib/app-logger', () => ({ logAppEvent: mocks.logAppEvent }));
vi.mock('../lib/app-diagnostics', () => ({ reportAppError: mocks.reportAppError }));

afterEach(() => cleanup());

describe('ACCOUNT-060: shared account sign-in dialog', () => {
  it('offers Google, email, and anonymous continuation with the browser-only warning', () => {
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    expect(screen.getByRole('button', { name: /sign in with google/i })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /email/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue with email/i })).toBeTruthy();
    expect(screen.getByText(/songs and chats.*only.*browser.*not backed up/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /continue without an account/i })).toBeTruthy();
  });

  it('closes when the visitor continues anonymously', () => {
    const onOpenChange = vi.fn();
    render(<AccountAuthDialog open onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: /continue without an account/i }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mocks.logAppEvent).toHaveBeenCalledWith('account.auth_dialog.continued_anonymously', expect.any(Object));
  });

  it('starts Google OAuth without logging account details', () => {
    mocks.supabase.auth.signInWithOAuth.mockResolvedValue({ error: null });
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /sign in with google/i }));
    expect(mocks.supabase.auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: window.location.origin } });
  });

  it('sends an email link for account sign-in or creation', () => {
    mocks.supabase.auth.signInWithOtp.mockResolvedValue({ error: null });
    render(<AccountAuthDialog open onOpenChange={() => {}} />);
    fireEvent.change(screen.getByRole('textbox', { name: /email/i }), { target: { value: ' pianist@example.com ' } });
    fireEvent.click(screen.getByRole('button', { name: /continue with email/i }));
    expect(mocks.supabase.auth.signInWithOtp).toHaveBeenCalledWith({ email: 'pianist@example.com', options: { emailRedirectTo: window.location.origin } });
  });
});
