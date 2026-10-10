'use client';

import { useState } from 'react';
import { Mail, TriangleAlert } from 'lucide-react';
import { logAppEvent } from '@/lib/app-logger';
import { reportAppError } from '@/lib/app-diagnostics';
import { getSupabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function AccountAuthDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [emailView, setEmailView] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [status, setStatus] = useState('');

  const signInWithGoogle = async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setStatus('Sign-in is unavailable. You can continue using the app in this browser.');
      return;
    }
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'oauth', provider: 'google' });
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } });
      if (!error) return;
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'oauth', provider: 'google' });
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'oauth', provider: 'google' });
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    }
  };

  const sendEmailCode = async () => {
    const supabase = getSupabase();
    if (!supabase || !email.trim()) {
      setStatus('Email sign-in is unavailable.');
      return;
    }
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
      if (error) throw error;
      setCodeSent(true);
      setStatus('Check your email for a sign-in link or six-digit code.');
      logAppEvent('account.sign_in.email_code_sent', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
    } catch (error) {
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
      setStatus(`A sign-in email could not be sent.${reference ? ` Reference: ${reference}.` : ''}`);
    }
  };

  const verifyEmailCode = async () => {
    const supabase = getSupabase();
    if (!supabase || !email.trim() || !code.trim()) return;
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
    try {
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
      if (error) throw error;
      logAppEvent('account.sign_in.completed', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      onOpenChange(false);
    } catch (error) {
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      setStatus(`That code could not be verified.${reference ? ` Reference: ${reference}.` : ''}`);
    }
  };

  const returnToChoices = () => {
    setEmailView(false);
    setCodeSent(false);
    setCode('');
    setStatus('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="min-w-0 sm:max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>{emailView ? 'Sign in with email' : 'Sign in or create an account'}</DialogTitle>
          <DialogDescription>{emailView ? 'We’ll email you a one-time code to sign in.' : 'Keep your songs and chats backed up with an account.'}</DialogDescription>
        </DialogHeader>
        {emailView ? (
          <div className="space-y-3">
            <input
              aria-label="Email address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm"
            />
            {codeSent ? (
              <>
                <input
                  aria-label="Email code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  placeholder="Six-digit code"
                  className="h-10 w-full min-w-0 rounded-lg border border-input bg-transparent px-3 text-sm"
                />
                <Button type="button" className="w-full justify-center" disabled={code.trim().length !== 6} onClick={() => void verifyEmailCode()}>
                  Verify code
                </Button>
                <Button type="button" variant="link" className="w-full" onClick={() => void sendEmailCode()}>
                  Resend code
                </Button>
              </>
            ) : (
              <Button type="button" className="w-full justify-center" disabled={!email.trim()} onClick={() => void sendEmailCode()}>
                Send code
              </Button>
            )}
            <Button type="button" variant="ghost" className="w-full justify-center" onClick={returnToChoices}>
              Back
            </Button>
            {status ? <output className="block text-sm text-muted-foreground">{status}</output> : null}
          </div>
        ) : (
          <div className="space-y-3">
            <Button type="button" variant="outline" className="w-full justify-center gap-2" onClick={() => void signInWithGoogle()}>
              <GoogleLogo /> Continue with Google
            </Button>
            <Button type="button" variant="outline" className="w-full justify-center gap-2" onClick={() => { setEmailView(true); setStatus(''); }}>
              <Mail data-testid="email-provider-icon" aria-hidden="true" className="size-4 text-muted-foreground" /> Continue with email
            </Button>
            <p className="flex items-start gap-2 text-xs text-muted-foreground"><TriangleAlert data-testid="account-backup-warning-icon" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-red-400" />Your songs and chats are stored only in this browser and are not backed up.</p>
            {status ? <output className="block text-sm text-muted-foreground">{status}</output> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function GoogleLogo() {
  return (
    <svg data-testid="google-provider-icon" aria-hidden="true" className="size-4" viewBox="0 0 48 48">
      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2v5.1h6.7c3.9-3.6 6-8.8 6-15Z" />
      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.8l-6.7-5.1c-1.8 1.2-4 2-6.8 2-5.3 0-9.8-3.6-11.4-8.5H5.7v5.3A20 20 0 0 0 24 44Z" />
      <path fill="#FBBC05" d="M12.6 27.6a12 12 0 0 1 0-7.2v-5.3H5.7a20 20 0 0 0 0 17.8l6.9-5.3Z" />
      <path fill="#EA4335" d="M24 11.9c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 5.8 29.5 4 24 4A20 20 0 0 0 5.7 15.1l6.9 5.3c1.6-4.9 6.1-8.5 11.4-8.5Z" />
    </svg>
  );
}
