'use client';

import { useState } from 'react';
import { logAppEvent } from '@/lib/app-logger';
import { reportAppError } from '@/lib/app-diagnostics';
import { emailAuthLabel } from '@/lib/account-auth-copy';
import { getSupabase } from '@/lib/supabase';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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

  const signInWithEmail = async () => {
    const supabase = getSupabase();
    if (!supabase || !email.trim()) return;
    logAppEvent('account.sign_in.started', { feature: 'account', operation: 'sign-in', stage: 'magic-link' });
    try {
      const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
      if (!error) {
        setStatus('Sign-in link sent. Check your email.');
        return;
      }
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'magic-link' });
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    } catch (error) {
      const reference = reportAppError(error, { feature: 'account', operation: 'sign-in', stage: 'magic-link' });
      setStatus(`Sign-in could not be started.${reference ? ` Reference: ${reference}.` : ''}`);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="min-w-0 sm:max-w-md [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle>Sign in or create an account</DialogTitle>
          <DialogDescription>Keep your songs and chats backed up with an account.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Button type="button" variant="outline" className="w-full" onClick={() => void signInWithGoogle()}>
            Sign in with Google
          </Button>
          <div className="flex gap-2">
            <input
              aria-label="Email address"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="h-10 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-3 text-sm"
            />
            <Button type="button" disabled={!email.trim()} onClick={() => void signInWithEmail()}>{emailAuthLabel}</Button>
          </div>
          <p className="text-xs text-muted-foreground">Your songs and chats are stored only in this browser and are not backed up.</p>
          {status ? <output className="block text-sm text-muted-foreground">{status}</output> : null}
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" className="w-full sm:w-auto" onClick={() => { logAppEvent('account.auth_dialog.continued_anonymously', { feature: 'account', operation: 'continue-anonymously', stage: 'dialog' }); onOpenChange(false); }}>
            Continue without an account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
