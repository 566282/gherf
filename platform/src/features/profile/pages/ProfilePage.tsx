import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AppPage } from '@/components/ui/AppPage';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { formatCurrency } from '@/lib/auth';
import { useAuth } from '@/app/providers/AuthProvider';
import { evaluateWithdrawalPolicy, resolveMembershipPlan } from '@/services/api/membership';
import { evaluateMultiplierPricing } from '@/services/api/membershipLifecycle';
import { previewFiatProvider, quoteFiatFee } from '@/services/api/p2pMerchant';
import {
  enrollTotpFactor,
  listActiveSessions,
  listMfaFactors,
  listNotifications,
  listRewardLedger,
  listWalletActivity,
  revokeSession,
  unenrollMfaFactor,
  updateProfile,
  updateMemberPlan,
  verifyTotpEnrollment,
} from '@/services/api/auth';
import type { DeviceSession, MfaFactor, NotificationItem, RewardLedgerItem, WalletActivity } from '@/types/auth';

export function ProfilePage(): JSX.Element {
  const { profile, refreshProfile } = useAuth();
  const location = useLocation();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [rewards, setRewards] = useState<RewardLedgerItem[]>([]);
  const [walletActivity, setWalletActivity] = useState<WalletActivity[]>([]);
  const [mfaFactors, setMfaFactors] = useState<MfaFactor[]>([]);
  const [deviceSessions, setDeviceSessions] = useState<DeviceSession[]>([]);
  const [totpFactorId, setTotpFactorId] = useState<string | null>(null);
  const [totpQrCode, setTotpQrCode] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState('');
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);
  const [planMessage, setPlanMessage] = useState<string | null>(null);
  const [upgradeQuotes, setUpgradeQuotes] = useState<Record<number, { provider: string; fee: number; total: number }>>({});
  const [displayName, setDisplayName] = useState(profile?.fullName ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!profile) return;

    setDisplayName(profile.fullName ?? '');

    void listNotifications(profile.id).then(setNotifications).catch(() => setNotifications([]));
    void listRewardLedger(profile.id).then(setRewards).catch(() => setRewards([]));
    void listWalletActivity(profile.id).then(setWalletActivity).catch(() => setWalletActivity([]));
    void listMfaFactors().then(setMfaFactors).catch(() => setMfaFactors([]));
    void listActiveSessions().then(setDeviceSessions).catch(() => setDeviceSessions([]));
  }, [profile]);

  const refreshSecurityData = async () => {
    const [factors, sessions] = await Promise.all([listMfaFactors(), listActiveSessions()]);
    setMfaFactors(factors);
    setDeviceSessions(sessions);
  };

  if (!profile) {
    return (
      <Card className="border border-foreground/10 bg-foreground/5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Profile</h1>
        <p className="mt-2 text-mist/80">Sign in to view your account profile.</p>
      </Card>
    );
  }

  const nextTierCandidates = [profile.levelTier + 1, profile.levelTier + 2]
    .filter((tier) => tier <= 100)
    .map((tier) => resolveMembershipPlan(tier));
  const withdrawalPolicy = evaluateWithdrawalPolicy({
    level: profile.levelTier,
    balance: profile.walletBalance,
    withdrawalCount: 0,
    requestAmount: Math.min(profile.walletBalance, 10000),
    feePaid: true,
  });
  const multiplierPricing = evaluateMultiplierPricing(profile.levelTier);
  // Advertisers and campaign managers cannot open the /app earner routes.
  const isEarner = profile.role === 'registered_user' || profile.role === 'moderator' || profile.role === 'guest';
  const shellBase = location.pathname.startsWith('/business') ? '/business' : '/app';

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateProfile(profile.id, {
        fullName: displayName,
        twoFactorEnabled: profile.twoFactorEnabled,
      });
      await refreshProfile();
    } finally {
      setSaving(false);
    }
  };

  const handleUpgradePlan = async (targetTier: number) => {
    setPlanMessage(null);

    try {
      const resolvedPlan = resolveMembershipPlan(targetTier);
      await updateMemberPlan(profile.id, targetTier, resolvedPlan.price, resolvedPlan.currency);
      await refreshProfile();
      setPlanMessage(`${resolvedPlan.label} upgrade request created. Activation will occur after confirmed settlement.`);
    } catch (error) {
      setPlanMessage(error instanceof Error ? error.message : 'Unable to upgrade plan right now.');
    }
  };

  useEffect(() => {
    let active = true;
    if (!profile) return;

    const loadQuotes = async () => {
      const quoteEntries = await Promise.all(
        nextTierCandidates.map(async (plan) => {
          const [provider, quote] = await Promise.all([
            previewFiatProvider('membership', plan.currency),
            quoteFiatFee({
              userId: profile.id,
              moduleKey: 'membership',
              intentType: 'membership_plan_upgrade',
              amount: plan.price,
              currency: plan.currency,
            }),
          ]);

          return [plan.level, { provider: provider.providerKey, fee: quote.feeAmount, total: quote.totalAmount }] as const;
        }),
      );

      if (!active) return;
      setUpgradeQuotes(Object.fromEntries(quoteEntries));
    };

    void loadQuotes().catch(() => {
      if (!active) return;
      setUpgradeQuotes({});
    });

    return () => {
      active = false;
    };
  }, [profile?.id, profile?.levelTier]);

  const handleStartTotpEnrollment = async () => {
    setSecurityMessage(null);
    try {
      const enrolled = await enrollTotpFactor('InvestPro Authenticator');
      setTotpFactorId(enrolled.factorId);
      setTotpQrCode(enrolled.qrCode);
      setSecurityMessage('Scan the QR code in your authenticator app, then enter the 6-digit code.');
    } catch (error) {
      setSecurityMessage(error instanceof Error ? error.message : 'Unable to start 2FA setup.');
    }
  };

  const handleVerifyTotp = async () => {
    if (!totpFactorId || !totpCode.trim()) {
      setSecurityMessage('Enter the verification code from your authenticator app.');
      return;
    }

    setSecurityMessage(null);
    try {
      await verifyTotpEnrollment(totpFactorId, totpCode.trim());
      setTotpCode('');
      setTotpFactorId(null);
      setTotpQrCode(null);
      await refreshSecurityData();
      await refreshProfile();
      setSecurityMessage('Two-factor authentication enabled.');
    } catch (error) {
      setSecurityMessage(error instanceof Error ? error.message : 'Unable to verify the authenticator code.');
    }
  };

  const handleDisableMfa = async (factorId: string) => {
    setSecurityMessage(null);
    try {
      await unenrollMfaFactor(factorId);
      await refreshSecurityData();
      await refreshProfile();
      setSecurityMessage('Two-factor authentication updated.');
    } catch (error) {
      setSecurityMessage(error instanceof Error ? error.message : 'Unable to disable factor.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    setSecurityMessage(null);
    try {
      await revokeSession(sessionId, 'user_revoked');
      await refreshSecurityData();
      setSecurityMessage('Session revoked.');
    } catch (error) {
      setSecurityMessage(error instanceof Error ? error.message : 'Unable to revoke session.');
    }
  };

  return (
    <AppPage>
      <Card className="border border-foreground/10 bg-foreground/5">
        <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div>
            <PageHeader
              eyebrow="Account"
              title={profile.fullName ?? 'Unnamed user'}
              description={profile.email}
            />
            {isEarner ? (
              <div className="mt-4 flex flex-wrap gap-3">
                <Link to="/app/wallet" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                  Open wallet
                </Link>
                <Link to={`${shellBase}/notifications`} className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                  View notifications
                </Link>
                <Link to="/app/tasks" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                  Resume tasks
                </Link>
                <Link to="/app/onboarding" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                  Task onboarding
                </Link>
                <Link to="/app/gamification" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                  View leaderboard
                </Link>
              </div>
            ) : null}
          </div>
          <div className="grid gap-2 text-sm text-mist/80">
            <span>Referral code: {profile.referralCode}</span>
            <span>Wallet balance: {formatCurrency(profile.walletBalance)}</span>
            <span>Reputation: {profile.reputationScore}</span>
            <span>Member plan: {profile.levelLabel} · Tier {profile.levelTier}</span>
          </div>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="text-sm text-mist/80">Display name</span>
            <input className="input-base" value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <div className="grid gap-2">
            <span className="text-sm text-mist/80">Security</span>
            <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm text-mist/80">
              <p>Email verified: {profile.isEmailVerified ? 'Yes' : 'No'}</p>
              <p>Two-factor enabled: {profile.twoFactorEnabled ? 'Yes' : 'No'}</p>
              <p>Level: {profile.levelLabel}</p>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button className="rounded-xl bg-accent px-4 py-2 font-medium text-accent-foreground shadow-[0_10px_30px_rgba(201,130,78,0.2)] disabled:opacity-60" onClick={() => void handleSave()} disabled={saving}>
            {saving ? 'Saving...' : 'Save profile'}
          </button>
          {nextTierCandidates.map((plan) => (
            <div key={plan.level} className="flex flex-col gap-1 rounded-xl border border-foreground/10 px-4 py-2 text-mist">
              <button className="text-left hover:text-foreground" onClick={() => void handleUpgradePlan(plan.level)}>
                Upgrade to Tier {plan.level} ({plan.label})
              </button>
              <p className="text-xs text-mist/70">
                {upgradeQuotes[plan.level]
                  ? `Provider: ${upgradeQuotes[plan.level].provider} · Fee: ${formatCurrency(upgradeQuotes[plan.level].fee, plan.currency)} · Total: ${formatCurrency(upgradeQuotes[plan.level].total, plan.currency)}`
                  : 'Loading fee quote...'}
              </p>
            </div>
          ))}
          <button className="rounded-xl border border-foreground/10 px-4 py-2 text-mist hover:bg-foreground/5" onClick={() => void refreshProfile()}>
            Refresh
          </button>
        </div>
        {planMessage ? <p className="mt-3 text-sm text-success">{planMessage}</p> : null}
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="text-xl font-semibold">Membership timeline</h2>
          <ul className="mt-4 space-y-2 text-sm text-mist/80">
            <li>Current plan: Tier {profile.levelTier} ({profile.levelLabel})</li>
            <li>Wallet balance: {formatCurrency(profile.walletBalance)}</li>
            <li>Reward balance: {formatCurrency(profile.rewardBalance)}</li>
          </ul>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Withdrawal eligibility</h2>
          <p className="mt-3 text-sm text-mist/80">Status: {withdrawalPolicy.allowed ? 'Eligible' : withdrawalPolicy.reason}</p>
          <p className="mt-2 text-sm text-mist/80">Minimum: {formatCurrency(withdrawalPolicy.minThreshold)}</p>
          <p className="mt-2 text-sm text-mist/80">Maximum: {formatCurrency(withdrawalPolicy.maxWithdrawal)}</p>
          <p className="mt-2 text-sm text-mist/80">Hold window: {withdrawalPolicy.holdDays} day(s)</p>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Multiplier premium</h2>
          <p className="mt-3 text-sm text-mist/80">Activation price: {formatCurrency(multiplierPricing.amount, multiplierPricing.currency)}</p>
          <p className="mt-2 text-sm text-mist/80">Gateway required: {multiplierPricing.requiresGatewayPayment ? 'Yes' : 'No'}</p>
          <p className="mt-2 text-sm text-mist/80">Formula: {multiplierPricing.priceFormula}</p>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <h2 className="text-xl font-semibold">Badges</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {profile.badges.length ? profile.badges.map((badge) => <span key={badge} className="rounded-full bg-success/15 px-3 py-1 text-sm text-success">{badge}</span>) : <p className="text-sm text-mist/60">No badges yet.</p>}
          </div>
        </Card>
        <Card>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-semibold">Notifications</h2>
            <Link to={`${shellBase}/notifications`} className="text-sm text-accent/90 hover:text-accent">Open inbox →</Link>
          </div>
          <ul className="mt-4 space-y-3 text-sm text-mist/80">
            {notifications.length ? notifications.map((item) => <li key={item.id} className="rounded-xl border border-foreground/10 bg-foreground/5 p-3"><p className="font-medium text-foreground">{item.title}</p><p>{item.message}</p></li>) : <li>No notifications yet.</li>}
          </ul>
        </Card>
        <Card>
          <h2 className="text-xl font-semibold">Reward history</h2>
          <ul className="mt-4 space-y-3 text-sm text-mist/80">
            {rewards.length ? rewards.map((item) => <li key={item.id} className="rounded-xl border border-foreground/10 bg-foreground/5 p-3"><p className="font-medium text-foreground">{item.action}</p><p>{formatCurrency(item.amount, item.currency)}</p></li>) : <li>No reward activity yet.</li>}
          </ul>
          <div className="mt-4 flex flex-wrap gap-3">
            {isEarner ? <Link to="/app/wallet" className="text-sm text-accent/90 hover:text-accent">Review wallet activity →</Link> : null}
            <Link to="/help-center" className="text-sm text-accent/90 hover:text-accent">Open support center →</Link>
          </div>
        </Card>
      </div>

      <Card>
        <h2 className="text-xl font-semibold">Wallet activity</h2>
        <ul className="mt-4 space-y-3 text-sm text-mist/80">
          {walletActivity.length ? walletActivity.map((item) => <li key={item.id} className="flex items-center justify-between rounded-xl border border-foreground/10 bg-foreground/5 p-3"><span>{item.note ?? 'Wallet update'}</span><span>{formatCurrency(item.amount)} · {formatCurrency(item.balanceAfter)}</span></li>) : <li>No wallet transactions yet.</li>}
        </ul>
        {isEarner ? (
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/app/wallet" className="text-sm text-accent/90 hover:text-accent">Open wallet →</Link>
            <Link to="/app/tasks" className="text-sm text-accent/90 hover:text-accent">Resume tasks →</Link>
          </div>
        ) : null}
      </Card>

      <Card>
        <h2 className="text-xl font-semibold">Security center</h2>
        <p className="mt-2 text-sm text-mist/70">Manage two-factor authentication and active device sessions.</p>
        {securityMessage ? <p className="mt-3 text-sm text-success">{securityMessage}</p> : null}

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4">
            <h3 className="text-lg font-semibold text-foreground">Two-factor authentication</h3>
            <ul className="mt-3 space-y-2 text-sm text-mist/80">
              {mfaFactors.length === 0 ? <li>No factors enrolled.</li> : mfaFactors.map((factor) => (
                <li key={factor.id} className="flex items-center justify-between gap-3 rounded-lg border border-foreground/10 bg-black/10 px-3 py-2">
                  <span>{factor.friendlyName ?? factor.factorType} · {factor.status}</span>
                  <button className="rounded-lg border border-foreground/15 px-2 py-1 text-xs hover:bg-foreground/10" onClick={() => void handleDisableMfa(factor.id)}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            {!totpFactorId ? (
              <button className="mt-4 rounded-xl bg-accent px-4 py-2 font-medium text-accent-foreground shadow-[0_10px_30px_rgba(201,130,78,0.2)]" onClick={() => void handleStartTotpEnrollment()}>
                Add authenticator app
              </button>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="overflow-hidden rounded-lg border border-foreground/10 bg-surface p-3">
                  {totpQrCode ? <div dangerouslySetInnerHTML={{ __html: totpQrCode }} /> : null}
                </div>
                <input className="input-base" placeholder="Enter 6-digit code" value={totpCode} onChange={(event) => setTotpCode(event.target.value)} />
                <button className="rounded-xl border border-foreground/10 px-4 py-2 text-mist hover:bg-foreground/5" onClick={() => void handleVerifyTotp()}>
                  Verify and enable 2FA
                </button>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4">
            <h3 className="text-lg font-semibold text-foreground">Active sessions</h3>
            <ul className="mt-3 space-y-2 text-sm text-mist/80">
              {deviceSessions.length === 0 ? <li>No active sessions recorded.</li> : deviceSessions.map((session) => (
                <li key={session.id} className="rounded-lg border border-foreground/10 bg-black/10 p-3">
                  <p className="text-foreground">{session.isCurrentSession ? 'Current device' : 'Device session'}{session.isTrusted ? ' · trusted' : ''}</p>
                  <p className="text-xs text-mist/70">Last seen: {new Date(session.lastSeenAt).toLocaleString()}</p>
                  <p className="text-xs text-mist/70">Expires: {new Date(session.expiresAt).toLocaleString()}</p>
                  {!session.isCurrentSession && !session.isRevoked ? (
                    <button className="mt-2 rounded-lg border border-foreground/15 px-2 py-1 text-xs hover:bg-foreground/10" onClick={() => void handleRevokeSession(session.sessionId)}>
                      Revoke
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>
    </AppPage>
  );
}
