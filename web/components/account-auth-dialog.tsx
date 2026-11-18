'use client';

import { useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import { logAppEvent } from '@/lib/app-logger';
import { captureProductAnalyticsEvent, isSignupCreatedDuringAttempt } from '@/lib/product-analytics';
import { reportAppError } from '@/lib/app-diagnostics';
import { clearOAuthAttempt, startOAuthAttempt } from '@/lib/oauth-diagnostics';
import { getSupabase } from '@/lib/supabase';
import { accountAuthRedirectUrl } from '@/lib/account-auth-redirect';
import { emailAuthDescription } from '@/lib/account-auth-copy';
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
  initialStatus = '',
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialStatus?: string;
}) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [emailView, setEmailView] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const sendingRef = useRef(false);
  const verificationRef = useRef(false);
  const emailAttemptStartedAt = useRef<number | null>(null);
  const flowGeneration = useRef(0);
  const [status, setStatus] = useState(initialStatus);

  const resetFlow = () => {
    flowGeneration.current += 1;
    sendingRef.current = false;
    setEmail('');
    setCode('');
    setEmailView(false);
    setCodeSent(false);
    setSubmittedEmail('');
    emailAttemptStartedAt.current = null;
    setIsSending(false);
    verificationRef.current = false;
    setIsVerifying(false);
    setStatus('');
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) resetFlow();
    onOpenChange(nextOpen);
  };

  const signInWithGoogle = async () => {
    const supabase = getSupabase();
    if (!supabase) {
      setStatus('Sign-in is unavailable. You can continue using the app in this browser.');
      return;
    }
    const attempt = startOAuthAttempt('google');
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'oauth', provider: 'google', requestId: attempt.flowId });
    try {
      const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: accountAuthRedirectUrl() } });
      if (!error) return;
      clearOAuthAttempt();
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'oauth-start', provider: 'google', requestId: attempt.flowId });
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'oauth-start', provider: 'google', requestId: attempt.flowId, errorName: error.name }, 'error');
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    } catch (error) {
      clearOAuthAttempt();
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'oauth-start', provider: 'google', requestId: attempt.flowId });
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'oauth-start', provider: 'google', requestId: attempt.flowId, errorName: error instanceof Error ? error.name : 'Error' }, 'error');
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    }
  };

  const sendEmailCode = async () => {
    const supabase = getSupabase();
    const targetEmail = codeSent ? submittedEmail : email.trim();
    if (!supabase || !targetEmail || sendingRef.current) {
      setStatus('Email sign-in is unavailable.');
      return;
    }
    sendingRef.current = true;
    setIsSending(true);
    const generation = flowGeneration.current;
    emailAttemptStartedAt.current = Date.now();
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: targetEmail, options: { emailRedirectTo: accountAuthRedirectUrl() } });
      if (error) throw error;
      if (flowGeneration.current !== generation) return;
      setSubmittedEmail(targetEmail);
      setCodeSent(true);
      setStatus('Check your email for a sign-in link or six-digit code.');
      logAppEvent('account.sign_in.email_code_sent', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
    } catch (error) {
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'email-otp' });
      if (flowGeneration.current === generation) setStatus(`A sign-in email could not be sent.${reference ? ` Reference: ${reference}.` : ''}`);
    } finally {
      if (flowGeneration.current === generation) {
        sendingRef.current = false;
        setIsSending(false);
      }
    }
  };

  const verifyEmailCode = async () => {
    const supabase = getSupabase();
    if (!supabase || !submittedEmail || !code.trim() || verificationRef.current) return;
    verificationRef.current = true;
    setIsVerifying(true);
    const generation = flowGeneration.current;
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
    try {
      const { data, error } = await supabase.auth.verifyOtp({ email: submittedEmail, token: code.trim(), type: 'email' });
      if (error) throw error;
      if (flowGeneration.current !== generation) return;
      const verifiedUser = data?.user;
      const emailAttemptStarted = emailAttemptStartedAt.current;
      if (verifiedUser && emailAttemptStarted !== null && isSignupCreatedDuringAttempt(verifiedUser.created_at, emailAttemptStarted)) {
        captureProductAnalyticsEvent('account_signup_completed', { provider: 'email' });
      }
      logAppEvent('account.sign_in.completed', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      handleOpenChange(false);
    } catch (error) {
      if (flowGeneration.current !== generation) return;
      logAppEvent('account.sign_in.failed', { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'email-otp-verify' });
      setStatus(`That code could not be verified.${reference ? ` Reference: ${reference}.` : ''}`);
    } finally {
      if (flowGeneration.current === generation) {
        verificationRef.current = false;
        setIsVerifying(false);
      }
    }
  };

  const returnToChoices = () => {
    flowGeneration.current += 1;
    setEmailView(false);
    setCodeSent(false);
    setCode('');
    setSubmittedEmail('');
    setStatus('');
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="min-w-0 sm:max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>{emailView ? 'Sign in with email' : 'Sign in or create an account'}</DialogTitle>
          <DialogDescription>{emailView ? emailAuthDescription : 'Keep your songs and chats backed up with an account.'}</DialogDescription>
        </DialogHeader>
        {emailView ? (
          <div className="space-y-3">
            <input
              aria-label="Email address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              disabled={codeSent || isSending}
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
                <Button type="button" className="w-full justify-center" disabled={code.trim().length !== 6 || isVerifying || isSending} onClick={() => void verifyEmailCode()}>
                  {isVerifying ? 'Verifying…' : 'Verify code'}
                </Button>
                <Button type="button" variant="link" className="w-full" disabled={isSending || isVerifying} onClick={() => void sendEmailCode()}>
                  Resend code
                </Button>
              </>
            ) : (
              <Button type="button" className="w-full justify-center" disabled={!email.trim() || isSending} onClick={() => void sendEmailCode()}>
                Send code
              </Button>
            )}
            <Button type="button" variant="ghost" className="w-full justify-center" disabled={isSending || isVerifying} onClick={returnToChoices}>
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
