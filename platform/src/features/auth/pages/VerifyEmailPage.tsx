import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/app/providers/AuthProvider';
import { resendVerificationEmail, signOut } from '@/services/api/auth';
import type { AppRole } from '@/types/auth';

function getDefaultRouteForRole(role: AppRole | undefined): string {
  if (role === 'super_admin') return '/admin';
  if (role === 'advertiser' || role === 'campaign_manager') return '/business';
  return '/app';
}

export function VerifyEmailPage(): JSX.Element {
  const { profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [isResending, setIsResending] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.isActive && profile.status === 'active') {
      navigate(getDefaultRouteForRole(profile.role), { replace: true });
    }
  }, [navigate, profile?.isActive, profile?.role, profile?.status]);

  const handleResend = async () => {
    const email = profile?.email;
    if (!email) {
      setError('No email address is available for this account. Sign in and try again.');
      return;
    }

    setIsResending(true);
    setError(null);
    setMessage(null);

    try {
      await resendVerificationEmail(email);
      setMessage(`A fresh confirmation email has been sent to ${email}.`);
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : 'Unable to resend the confirmation email.');
    } finally {
      setIsResending(false);
    }
  };

  const handleCheckStatus = async () => {
    setIsChecking(true);
    setError(null);
    setMessage(null);

    try {
      await refreshProfile();
      setMessage('Account status refreshed. If your email is confirmed, you will be redirected automatically.');
    } catch (checkError) {
      setError(checkError instanceof Error ? checkError.message : 'Unable to refresh the account status.');
    } finally {
      setIsChecking(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut();
    } finally {
      window.location.assign('/login');
    }
  };

  return (
    <div className="grid min-h-[70vh] place-items-center px-4 py-12">
      <Card className="w-full max-w-lg space-y-4 border border-border bg-surface">
        <p className="text-sm uppercase tracking-[0.24em] text-accent">Account activation</p>
        <h1 className="text-3xl font-semibold text-foreground">Confirm your email address</h1>
        <p className="text-sm text-muted">
          Your profile is waiting for email confirmation. Open the link in your confirmation email to activate the
          account, then return here.
        </p>

        {profile?.email ? (
          <p className="rounded-xl border border-border bg-surface-elevated px-4 py-3 text-sm text-foreground">
            {profile.email}
          </p>
        ) : null}

        {profile?.status ? (
          <p className="text-xs uppercase tracking-[0.2em] text-muted">Profile status: {profile.status}</p>
        ) : null}

        {message ? <p className="text-sm text-success">{message}</p> : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}

        <div className="flex flex-wrap gap-3">
          <Button type="button" onClick={() => void handleResend()} disabled={isResending}>
            {isResending ? 'Sending...' : 'Resend confirmation email'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void handleCheckStatus()} disabled={isChecking}>
            {isChecking ? 'Checking...' : 'I have confirmed my email'}
          </Button>
          <Button type="button" variant="ghost" onClick={() => void handleSignOut()}>
            Sign out
          </Button>
        </div>
      </Card>
    </div>
  );
}
