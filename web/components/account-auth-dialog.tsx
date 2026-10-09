'use client';

import { useState } from 'react';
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
            <Button type="button" variant="outline" className="w-full justify-center" onClick={() => void signInWithGoogle()}>
              Sign in with Google
            </Button>
            <Button type="button" variant="outline" className="w-full justify-center" onClick={() => { setEmailView(true); setStatus(''); }}>
              Sign in with email
            </Button>
            <Button type="button" variant="outline" className="w-full justify-center" onClick={() => { logAppEvent('account.auth_dialog.continued_anonymously', { feature: 'account', operation: 'continue-anonymously', stage: 'dialog' }); onOpenChange(false); }}>
              Continue without an account
            </Button>
            <p className="text-xs text-muted-foreground">Your songs and chats are stored only in this browser and are not backed up.</p>
            {status ? <output className="block text-sm text-muted-foreground">{status}</output> : null}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
