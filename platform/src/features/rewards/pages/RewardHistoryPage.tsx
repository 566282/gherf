import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/app/providers/AuthProvider';
import { formatCurrency } from '@/lib/auth';
import { listRewardLedger, listWalletActivity } from '@/services/api/auth';
import { getMerchantProfileByUserId } from '@/services/api/p2pMerchant';
import { listMerchantKycRequirementsForCurrentUser, type MerchantKycRequirement } from '@/services/api/p2pKyc';
import {
  createWithdrawalRequest,
  listWalletAccounts,
  listWalletSettings,
  listWalletTransactions,
  listWalletTransfers,
  listWithdrawalRequests,
  transferWalletBalance,
  walletTransactionDirection,
} from '@/services/api/wallet';
import { evaluateWithdrawalPolicy, resolveMembershipPlan } from '@/services/api/membership';
import { evaluateMultiplierPricing } from '@/services/api/membershipLifecycle';
import { getAllowedTransferTargets, walletOperationalRules, walletTransferSources } from '@/services/api/walletPolicies';
import {
  listUserWithdrawalReceiptQueue,
  reportWithdrawalNonReceipt,
  userConfirmWithdrawalReceipt,
  type UserWithdrawalReceiptQueueItem,
} from '@/services/api/withdrawalOperations';
import type { WalletAccount, WalletTransaction, WalletTransfer, WalletWithdrawalMethod, WithdrawalRequest, WithdrawalRequestInput, WalletSettings, WalletAccountType } from '@/types';
import { walletAccountTypes } from '@/types';

const withdrawalMethodLabels: Record<WalletWithdrawalMethod, string> = {
  bank_transfer: 'Bank transfer',
  crypto: 'Crypto',
  paypal: 'PayPal',
  gift_cards: 'Gift cards',
  manual_payout: 'Manual payout',
};

const defaultWithdrawalMethod: WalletWithdrawalMethod = 'bank_transfer';

const walletAccountLabels: Record<WalletAccountType, string> = {
  main: 'Main Wallet',
  bonus: 'Bonus Wallet',
  referral: 'Referral Wallet',
  cashback: 'Cashback Wallet',
  reward: 'Reward Wallet',
  merchant_available: 'Merchant Available',
  merchant_reserved: 'Merchant Reserved',
  merchant_pending: 'Merchant Pending',
  merchant_locked: 'Merchant Locked',
};

const consumerWalletAccountTypes: WalletAccountType[] = ['main', 'bonus', 'referral', 'cashback', 'reward'];
const merchantWalletAccountTypes: WalletAccountType[] = ['merchant_available', 'merchant_reserved', 'merchant_pending', 'merchant_locked'];

function getDefaultWithdrawalDate(): string {
  const nextDay = new Date();
  nextDay.setDate(nextDay.getDate() + 1);
  return nextDay.toISOString().slice(0, 10);
}

function formatDateTime(value: string | null): string {
  if (!value) return '-';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function RewardHistoryPage() {
  const { profile } = useAuth();
  const [settings, setSettings] = useState<WalletSettings | null>(null);
  const [accounts, setAccounts] = useState<WalletAccount[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [transfers, setTransfers] = useState<WalletTransfer[]>([]);
  const [receiptQueue, setReceiptQueue] = useState<UserWithdrawalReceiptQueueItem[]>([]);
  const [receiptNotes, setReceiptNotes] = useState<Record<string, string>>({});
  const [rewards, setRewards] = useState<Awaited<ReturnType<typeof listRewardLedger>>>([]);
  const [walletActivity, setWalletActivity] = useState<Awaited<ReturnType<typeof listWalletActivity>>>([]);
  const [amount, setAmount] = useState('50');
  const [method, setMethod] = useState<WalletWithdrawalMethod>(defaultWithdrawalMethod);
  const [transferAmount, setTransferAmount] = useState('25');
  const [transferFrom, setTransferFrom] = useState<WalletAccountType>('reward');
  const [transferTo, setTransferTo] = useState<WalletAccountType>('main');
  const [transferNote, setTransferNote] = useState('Internal wallet transfer');
  const [isTransferPanelExpanded, setIsTransferPanelExpanded] = useState(false);
  const [isAuditSnapshotExpanded, setIsAuditSnapshotExpanded] = useState(false);
  const [isEarningsBreakdownExpanded, setIsEarningsBreakdownExpanded] = useState(false);
  const [isWalletDefinitionsExpanded, setIsWalletDefinitionsExpanded] = useState(false);
  const [isMerchantWalletsExpanded, setIsMerchantWalletsExpanded] = useState(false);
  const [isWithdrawalRequestExpanded, setIsWithdrawalRequestExpanded] = useState(false);
  const [isWithdrawalHistoryExpanded, setIsWithdrawalHistoryExpanded] = useState(false);
  const [isTransferHistoryExpanded, setIsTransferHistoryExpanded] = useState(false);
  const [isRewardHistoryExpanded, setIsRewardHistoryExpanded] = useState(false);
  const [isWalletAuditLogExpanded, setIsWalletAuditLogExpanded] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'withdraw' | 'history'>('overview');
  const [transferFilterWalletType, setTransferFilterWalletType] = useState<'all' | WalletAccountType>('all');
  const [transferFilterStatus, setTransferFilterStatus] = useState<'all' | WalletTransfer['status']>('all');
  const [transferFilterCurrency, setTransferFilterCurrency] = useState<'all' | string>('all');
  const [destinationLabel, setDestinationLabel] = useState('Primary payout account');
  const [destinationValue, setDestinationValue] = useState('');
  const [destinationCurrency, setDestinationCurrency] = useState('USD');
  const [scheduledFor, setScheduledFor] = useState(getDefaultWithdrawalDate());
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingReceipt, setIsConfirmingReceipt] = useState(false);
  const [isReportingNonReceipt, setIsReportingNonReceipt] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [merchantProfileStatus, setMerchantProfileStatus] = useState<string | null>(null);
  const [merchantKycRequirements, setMerchantKycRequirements] = useState<MerchantKycRequirement[]>([]);

  useEffect(() => {
    if (!profile) return;

    void listWalletSettings().then(setSettings).catch(() => setSettings(null));
    void listWalletAccounts(profile.id).then(setAccounts).catch(() => setAccounts([]));
    void listWalletTransactions(profile.id, 20).then(setTransactions).catch(() => setTransactions([]));
    void listWithdrawalRequests(profile.id, 12).then(setWithdrawals).catch(() => setWithdrawals([]));
    void listWalletTransfers(profile.id, 20).then(setTransfers).catch(() => setTransfers([]));
    void listUserWithdrawalReceiptQueue(20).then(setReceiptQueue).catch(() => setReceiptQueue([]));
    void listRewardLedger(profile.id).then(setRewards).catch(() => setRewards([]));
    void listWalletActivity(profile.id).then(setWalletActivity).catch(() => setWalletActivity([]));
    void getMerchantProfileByUserId(profile.id).then((merchantProfile) => setMerchantProfileStatus(merchantProfile?.status ?? null)).catch(() => setMerchantProfileStatus(null));
    void listMerchantKycRequirementsForCurrentUser(profile.id).then(setMerchantKycRequirements).catch(() => setMerchantKycRequirements([]));
  }, [profile]);

  const walletAccounts = useMemo(() => {
    const currency = settings?.currency ?? 'USD';
    const lookup = new Map<string, WalletAccount>();

    for (const account of accounts) {
      if (account.currency.toUpperCase() === currency.toUpperCase()) {
        lookup.set(account.walletType, account);
      }
    }

    return walletAccountTypes.map((walletType) => ({
      walletType,
      balance:
        lookup.get(walletType)?.availableBalance ??
        (walletType === 'main' ? profile?.walletBalance ?? 0 : walletType === 'reward' ? profile?.rewardBalance ?? 0 : 0),
    }));
  }, [accounts, profile?.rewardBalance, profile?.walletBalance, settings?.currency]);

  const consumerWalletAccounts = useMemo(
    () => walletAccounts.filter((account) => consumerWalletAccountTypes.includes(account.walletType)),
    [walletAccounts],
  );

  const merchantWalletAccounts = useMemo(
    () => walletAccounts.filter((account) => merchantWalletAccountTypes.includes(account.walletType)),
    [walletAccounts],
  );

  const merchantKycFullyApproved = useMemo(
    () =>
      merchantKycRequirements.length > 0
      && merchantKycRequirements.every((requirement) => requirement.status === 'approved' || requirement.status === 'waived'),
    [merchantKycRequirements],
  );

  const merchantWalletsLocked = useMemo(() => {
    if (!merchantWalletAccounts.some((account) => account.balance > 0)) {
      return false;
    }

    return merchantProfileStatus !== 'active' || !merchantKycFullyApproved;
  }, [merchantKycFullyApproved, merchantProfileStatus, merchantWalletAccounts]);

  const merchantWalletStatusMessage = useMemo(() => {
    if (!merchantWalletAccounts.some((account) => account.balance > 0)) {
      return 'Merchant wallets are hidden until balances are available.';
    }
    if (merchantProfileStatus !== 'active') {
      return 'Merchant account approval is still pending.';
    }
    if (!merchantKycFullyApproved) {
      return 'Complete and submit all merchant KYC requirements for approval to unlock these wallets.';
    }
    return 'Merchant wallets are unlocked.';
  }, [merchantKycFullyApproved, merchantProfileStatus, merchantWalletAccounts]);

  const summary = useMemo(() => {
    const totals = transactions.reduce(
      (accumulator, transaction) => {
        const amountValue = Math.abs(transaction.amount);

        if (transaction.transactionType === 'bonus_reward') accumulator.bonusRewards += amountValue;
        if (transaction.transactionType === 'referral_commission') accumulator.referralCommissions += amountValue;
        if (transaction.transactionType === 'cashback') accumulator.cashback += amountValue;
        if (transaction.transactionType === 'promotional_reward') accumulator.promotionalRewards += amountValue;
        if (transaction.transactionType === 'achievement_reward') accumulator.achievementRewards += amountValue;
        if (transaction.transactionType === 'processing_fee') accumulator.processingFees += amountValue;
        if (transaction.transactionType === 'withdrawal_request' && transaction.status === 'reserved') {
          accumulator.reservedWithdrawals += amountValue;
        }

        return accumulator;
      },
      {
        bonusRewards: 0,
        referralCommissions: 0,
        cashback: 0,
        promotionalRewards: 0,
        achievementRewards: 0,
        processingFees: 0,
        reservedWithdrawals: 0,
      },
    );

    return {
      currency: settings?.currency ?? 'USD',
      mainWallet: walletAccounts.find((item) => item.walletType === 'main')?.balance ?? 0,
      bonusWallet: walletAccounts.find((item) => item.walletType === 'bonus')?.balance ?? 0,
      referralWallet: walletAccounts.find((item) => item.walletType === 'referral')?.balance ?? 0,
      cashbackWallet: walletAccounts.find((item) => item.walletType === 'cashback')?.balance ?? 0,
      rewardWallet: walletAccounts.find((item) => item.walletType === 'reward')?.balance ?? 0,
      withdrawableBalance: walletAccounts.find((item) => item.walletType === 'main')?.balance ?? profile?.walletBalance ?? 0,
      pendingEarnings: walletAccounts.find((item) => item.walletType === 'reward')?.balance ?? profile?.rewardBalance ?? 0,
      earnings:
        walletAccounts.reduce((sum, item) => sum + item.balance, 0) ||
        (profile?.walletBalance ?? 0) + (profile?.rewardBalance ?? 0),
      totalBalance: walletAccounts.reduce((sum, item) => sum + item.balance, 0),
      ...totals,
    };
  }, [profile?.rewardBalance, profile?.walletBalance, settings?.currency, transactions, walletAccounts]);

  const walletFlow = useMemo(() => {
    const totals = transactions.reduce(
      (accumulator, transaction) => {
        const amountValue = Math.abs(transaction.amount);

        if (walletTransactionDirection(transaction.transactionType, transaction.amount) === 'debit') {
          accumulator.debits += amountValue;
        } else {
          accumulator.credits += amountValue;
        }

        return accumulator;
      },
      { credits: 0, debits: 0 },
    );

    return { ...totals, netFlow: totals.credits - totals.debits };
  }, [transactions]);

  const membershipPlan = resolveMembershipPlan(profile?.levelTier ?? 1);
  const membershipWithdrawalPolicy = evaluateWithdrawalPolicy({
    level: profile?.levelTier ?? 1,
    balance: profile?.walletBalance ?? 0,
    withdrawalCount: withdrawals.filter((item) => item.status === 'approved' || item.status === 'completed').length,
    requestAmount: Math.min(Math.max(Number(amount) || 0, 0), settings?.maxWithdrawal ?? 0),
    feePaid: true,
  });
  const membershipMultiplierPricing = evaluateMultiplierPricing(profile?.levelTier ?? 1);

  const amountNumber = Number(amount);
  const feePreview = useMemo(() => {
    if (!settings || !Number.isFinite(amountNumber) || amountNumber <= 0) {
      return { fee: 0, net: 0 };
    }

    const fee = Number(((amountNumber * settings.processingFeePercent) / 100).toFixed(2));
    return { fee, net: Number((amountNumber - fee).toFixed(2)) };
  }, [amountNumber, settings]);

  const supportedMethods = settings?.supportedMethods ?? [
    'bank_transfer',
    'crypto',
    'paypal',
    'gift_cards',
    'manual_payout',
  ];
  const internalTransfersEnabled = settings?.internalTransfersEnabled ?? false;
  const multiplierPremiumEnabled = settings?.multiplierPremiumEnabled ?? false;
  const allowedTransferTargets = getAllowedTransferTargets(transferFrom);
  const transferCurrencyOptions = useMemo(() => {
    const currencies = new Set<string>([settings?.currency ?? 'USD']);
    for (const item of transfers) currencies.add(item.currency);
    return ['all', ...Array.from(currencies).filter(Boolean)];
  }, [settings?.currency, transfers]);

  const filteredTransfers = useMemo(() => {
    return transfers.filter((transfer) => {
      const walletTypeMatches =
        transferFilterWalletType === 'all' ||
        transfer.fromWalletAccountId === transferFilterWalletType ||
        transfer.toWalletAccountId === transferFilterWalletType;
      const statusMatches = transferFilterStatus === 'all' || transfer.status === transferFilterStatus;
      const currencyMatches = transferFilterCurrency === 'all' || transfer.currency === transferFilterCurrency;
      return walletTypeMatches && statusMatches && currencyMatches;
    });
  }, [transferFilterCurrency, transferFilterStatus, transferFilterWalletType, transfers]);

  const handleWithdraw = async () => {
    if (!profile) return;

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const payload: WithdrawalRequestInput = {
        amount: amountNumber,
        method,
        destinationLabel,
        destinationValue,
        destinationCurrency,
        scheduledFor,
        note: note || undefined,
      };

      await createWithdrawalRequest(profile.id, payload);
      setStatusMessage('Withdrawal request submitted.');
      setAmount('50');
      setDestinationValue('');
      setScheduledFor(getDefaultWithdrawalDate());
      setNote('');

      const [nextSettings, nextAccounts, nextTransactions, nextWithdrawals, nextTransfers, nextReceiptQueue, nextRewards, nextWalletActivity] = await Promise.all([
        listWalletSettings(),
        listWalletAccounts(profile.id),
        listWalletTransactions(profile.id, 20),
        listWithdrawalRequests(profile.id, 12),
        listWalletTransfers(profile.id, 20),
        listUserWithdrawalReceiptQueue(20),
        listRewardLedger(profile.id),
        listWalletActivity(profile.id),
      ]);

      setSettings(nextSettings);
      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setWithdrawals(nextWithdrawals);
      setTransfers(nextTransfers);
      setReceiptQueue(nextReceiptQueue);
      setRewards(nextRewards);
      setWalletActivity(nextWalletActivity);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to submit withdrawal request.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmReceipt = async (item: UserWithdrawalReceiptQueueItem) => {
    if (!profile) return;

    setIsConfirmingReceipt(true);
    setStatusMessage(null);

    try {
      await userConfirmWithdrawalReceipt({
        withdrawalRequestId: item.withdrawalRequestId,
        note: receiptNotes[item.withdrawalRequestId]?.trim() || undefined,
        idempotencyKey: `user-receipt:${item.withdrawalRequestId}:${Date.now()}`,
      });

      const [nextWithdrawals, nextReceiptQueue, nextTransactions, nextAccounts] = await Promise.all([
        listWithdrawalRequests(profile.id, 12),
        listUserWithdrawalReceiptQueue(20),
        listWalletTransactions(profile.id, 20),
        listWalletAccounts(profile.id),
      ]);

      setWithdrawals(nextWithdrawals);
      setReceiptQueue(nextReceiptQueue);
      setTransactions(nextTransactions);
      setAccounts(nextAccounts);
      setStatusMessage('Receipt confirmed. Withdrawal settlement has been completed.');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to confirm withdrawal receipt.');
    } finally {
      setIsConfirmingReceipt(false);
    }
  };

  const handleReportNonReceipt = async (item: UserWithdrawalReceiptQueueItem) => {
    if (!profile) return;

    setIsReportingNonReceipt(true);
    setStatusMessage(null);

    try {
      await reportWithdrawalNonReceipt({
        withdrawalRequestId: item.withdrawalRequestId,
        actorUserId: profile.id,
        assignmentId: item.assignmentId,
        note: receiptNotes[item.withdrawalRequestId]?.trim() || undefined,
        reason: 'non_receipt_reported',
        idempotencyKey: `user-non-receipt:${item.withdrawalRequestId}:${Date.now()}`,
      });

      const [nextWithdrawals, nextReceiptQueue, nextTransactions, nextAccounts] = await Promise.all([
        listWithdrawalRequests(profile.id, 12),
        listUserWithdrawalReceiptQueue(20),
        listWalletTransactions(profile.id, 20),
        listWalletAccounts(profile.id),
      ]);

      setWithdrawals(nextWithdrawals);
      setReceiptQueue(nextReceiptQueue);
      setTransactions(nextTransactions);
      setAccounts(nextAccounts);
      setStatusMessage('A dispute review has been opened for this withdrawal.');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to report non-receipt.');
    } finally {
      setIsReportingNonReceipt(false);
    }
  };

  const handleTransfer = async () => {
    if (!profile) return;
    if (!internalTransfersEnabled) {
      setStatusMessage('Internal transfers are locked by admin. Please contact support.');
      return;
    }

    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const parsedAmount = Number(transferAmount);
      await transferWalletBalance(profile.id, transferFrom, transferTo, parsedAmount, transferNote || undefined, settings?.currency ?? 'USD');
      setStatusMessage('Internal wallet transfer completed.');
      setTransferAmount('25');
      setTransferNote('Internal wallet transfer');

      const [nextAccounts, nextTransactions, nextTransfers, nextWalletActivity] = await Promise.all([
        listWalletAccounts(profile.id),
        listWalletTransactions(profile.id, 20),
        listWalletTransfers(profile.id, 20),
        listWalletActivity(profile.id),
      ]);

      setAccounts(nextAccounts);
      setTransactions(nextTransactions);
      setTransfers(nextTransfers);
      setWalletActivity(nextWalletActivity);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to complete wallet transfer.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleTransferPanel = () => {
    setIsTransferPanelExpanded((current) => !current);
  };

  if (!profile) {
    return (
      <div className="space-y-6">
        <Card>
          <h1 className="text-3xl font-bold text-foreground">Wallet</h1>
          <p className="mt-2 text-muted">Sign in to view your balances and request a withdrawal.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="bg-[radial-gradient(circle_at_top_left,hsl(var(--chart-1)/0.16),transparent_36%),linear-gradient(135deg,hsl(var(--color-surface))_0%,hsl(var(--color-surface-elevated))_100%)]">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.24em] text-success">Wallet</p>
            <h1 className="mt-2 text-3xl font-bold text-foreground">Rewards, balances, and withdrawals</h1>
            <p className="mt-2 max-w-2xl text-muted">
              Track earnings, see what is pending, and move available funds into a withdrawal request with the correct payout method.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <a href="#withdrawal-request" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                Request withdrawal
              </a>
              <a href="#internal-transfer" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                Move funds
              </a>
              <a href="#wallet-summary" className="rounded-full border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-foreground transition hover:border-success/30 hover:bg-success/10">
                View wallet summary
              </a>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <label className="grid gap-2">
                <span className="text-sm text-muted">Wallet type</span>
                <select className="input-base" value={transferFilterWalletType} onChange={(event) => setTransferFilterWalletType(event.target.value as 'all' | WalletAccountType)}>
                  <option value="all">All wallets</option>
                  {walletAccountTypes.map((value) => <option key={value} value={value}>{walletAccountLabels[value]}</option>)}
                </select>
              </label>
              <label className="grid gap-2">
                <span className="text-sm text-muted">Status</span>
                <select className="input-base" value={transferFilterStatus} onChange={(event) => setTransferFilterStatus(event.target.value as 'all' | WalletTransfer['status'])}>
                  <option value="all">All statuses</option>
                  <option value="completed">Completed</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </label>
              <label className="grid gap-2">
                <span className="text-sm text-muted">Currency</span>
                <select className="input-base" value={transferFilterCurrency} onChange={(event) => setTransferFilterCurrency(event.target.value)}>
                  {transferCurrencyOptions.map((value) => (
                    <option key={value} value={value}>
                      {value === 'all' ? 'All currencies' : value}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>
          <div className="rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-4 text-sm text-muted shadow-soft">
            <p className="text-foreground">Base currency: {settings?.currency ?? 'USD'}</p>
            <p>Approval workflow: {settings?.approvalWorkflow ?? 'manual'}</p>
            <p>Supported methods: {supportedMethods.length}</p>
          </div>
        </div>
      </Card>

      <div
        role="tablist"
        aria-label="Wallet sections"
        className="flex flex-wrap gap-2"
        onKeyDown={(e) => {
          const tabs = ['overview', 'withdraw', 'history'] as const;
          const idx = tabs.indexOf(activeTab);
          let next = idx;
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') next = 0;
          else if (e.key === 'End') next = tabs.length - 1;
          else return;
          e.preventDefault();
          const nextTab = tabs[next];
          setActiveTab(nextTab);
          document.getElementById(`wallet-${nextTab}-tab`)?.focus();
        }}
      >
        {(['overview', 'withdraw', 'history'] as const).map((tab) => (
          <button
            key={tab}
            id={`wallet-${tab}-tab`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`wallet-${tab}-panel`}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${activeTab === tab ? 'border-accent bg-accent text-accent-foreground' : 'border-foreground/10 bg-foreground/5 text-foreground hover:border-success/30'}`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {activeTab === 'overview' ? (
      <div role="tabpanel" id="wallet-overview-panel" aria-labelledby="wallet-overview-tab" tabIndex={0}>
      <Card id="wallet-summary">
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm text-muted">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Membership plan</p>
            <p className="mt-2 text-lg font-semibold text-foreground">Tier {membershipPlan.level} · {membershipPlan.label}</p>
            <p className="mt-2">Catalog price: {formatCurrency(membershipPlan.price, membershipPlan.currency)}</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm text-muted">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Withdrawal policy</p>
            <p className="mt-2 text-foreground">{membershipWithdrawalPolicy.allowed ? 'Eligible by policy' : membershipWithdrawalPolicy.reason}</p>
            <p className="mt-2">Range: {formatCurrency(membershipWithdrawalPolicy.minThreshold)} to {formatCurrency(membershipWithdrawalPolicy.maxWithdrawal)}</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-foreground/5 p-4 text-sm text-muted">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Multiplier premium</p>
            <p className="mt-2 text-foreground">Activation: {formatCurrency(membershipMultiplierPricing.amount, membershipMultiplierPricing.currency)}</p>
            <p className="mt-2">Gateway payment: {membershipMultiplierPricing.requiresGatewayPayment ? 'Required' : 'Optional'}</p>
            <p className="mt-2">Status: {multiplierPremiumEnabled ? 'Unlocked by admin' : 'Locked by admin'}</p>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-success">Wallet accounts</p>
            <h2 className="mt-2 text-2xl font-semibold text-foreground">Multi-wallet balances</h2>
          </div>
          <p className="text-sm text-muted">Balances are backed by wallet accounts and synced with the profile wallet fields.</p>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {consumerWalletAccounts.map((account) => (
            <div key={account.walletType} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
              <p className="text-sm uppercase tracking-[0.18em] text-muted">{walletAccountLabels[account.walletType]}</p>
              <p className="mt-2 text-2xl font-semibold text-foreground">{formatCurrency(account.balance, summary.currency)}</p>
              <p className="mt-2 text-xs text-muted">{account.walletType === 'main' ? 'Withdrawable funds' : account.walletType === 'reward' ? 'Claimed reward earnings' : 'Internal wallet bucket'}</p>
            </div>
          ))}
        </div>

        {merchantWalletAccounts.some((account) => account.balance > 0) ? (
          <div className="mt-6 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 shadow-soft">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-success">Merchant wallets</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">Merchant wallet accounts</h3>
                <p className="mt-2 max-w-xl text-sm text-muted">This section is collapsed by default and unlocks only after merchant KYC completion and approval.</p>
              </div>
              <div className="flex flex-col items-start gap-2 md:items-end">
                <span className="rounded-full border border-foreground/10 bg-foreground/[0.04] px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
                  {merchantWalletsLocked ? 'Locked' : isMerchantWalletsExpanded ? 'Expanded' : 'Collapsed'}
                </span>
                {merchantWalletsLocked ? (
                  <Link
                    to="/app/merchant/kyc"
                    className="rounded-full border border-warning/40 bg-warning/10 px-4 py-2 text-sm text-warning transition hover:border-warning hover:bg-warning/10"
                  >
                    Locked - Complete merchant KYC
                  </Link>
                ) : (
                  <Button
                    type="button"
                    variant={isMerchantWalletsExpanded ? 'ghost' : 'primary'}
                    onClick={() => setIsMerchantWalletsExpanded((current) => !current)}
                  >
                    {isMerchantWalletsExpanded ? 'Collapse merchant wallets' : 'Expand merchant wallets'}
                  </Button>
                )}
              </div>
            </div>

            <p className="mt-3 rounded-lg border border-foreground/10 bg-foreground/[0.04] px-3 py-2 text-sm text-muted">{merchantWalletStatusMessage}</p>

            {isMerchantWalletsExpanded && !merchantWalletsLocked ? (
              <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                {merchantWalletAccounts.map((account) => (
                  <div key={account.walletType} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="text-sm uppercase tracking-[0.18em] text-muted">{walletAccountLabels[account.walletType]}</p>
                    <p className="mt-2 text-2xl font-semibold text-foreground">{formatCurrency(account.balance, summary.currency)}</p>
                    <p className="mt-2 text-xs text-muted">Merchant settlement wallet bucket.</p>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Available to withdraw</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{formatCurrency(summary.withdrawableBalance, summary.currency)}</p>
            <p className="mt-1 text-sm text-muted">Ready for a withdrawal request.</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Pending rewards</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{formatCurrency(summary.pendingEarnings, summary.currency)}</p>
            <p className="mt-1 text-sm text-muted">Rewards waiting to be claimed or settled.</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Reserved withdrawals</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{formatCurrency(summary.reservedWithdrawals, summary.currency)}</p>
            <p className="mt-1 text-sm text-muted">Held while requests are processed.</p>
          </div>
          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Recent totals</p>
            <p className="mt-2 text-2xl font-semibold text-foreground">{transactions.length + withdrawals.length + transfers.length}</p>
            <p className="mt-1 text-sm text-muted">Combined activity across wallet history.</p>
          </div>
        </div>

        <div className="mt-6 rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 shadow-soft">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-sm uppercase tracking-[0.2em] text-success">Wallet definitions</p>
              <p className="mt-2 text-sm text-muted">Main wallet and other wallet types with transfer/withdrawal behavior.</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              aria-expanded={isWalletDefinitionsExpanded}
              aria-controls="wallet-definitions-panel"
              onClick={() => setIsWalletDefinitionsExpanded((current) => !current)}
            >
              {isWalletDefinitionsExpanded ? 'Collapse' : 'Expand'}
            </Button>
          </div>
          {isWalletDefinitionsExpanded ? (
            <div id="wallet-definitions-panel" className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {walletAccountTypes.map((walletType) => {
                const rule = walletOperationalRules[walletType];

                return (
                  <div key={walletType} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="text-sm uppercase tracking-[0.18em] text-muted">{rule.label}</p>
                    <p className="mt-2 text-sm text-foreground/90">{rule.description}</p>
                    <p className="mt-2 text-xs text-muted">{rule.withdrawable ? 'Withdrawable directly' : `Transfer to ${getAllowedTransferTargets(walletType).map((value) => walletOperationalRules[value].label).join(', ') || 'none'}`}</p>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="mt-6 grid gap-4 xl:grid-cols-[1fr_0.8fr]">
          <div id="internal-transfer" className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 shadow-soft">
            <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-success">Internal transfer</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">Move funds between wallets</h3>
                <p className="mt-2 max-w-xl text-sm text-muted">
                  This panel stays collapsed until you choose to open it, and it always returns to the collapsed state when you close it or revisit the page.
                </p>
              </div>
              <div className="flex flex-col items-start gap-3 md:items-end">
                <span className="rounded-full border border-foreground/10 bg-foreground/[0.04] px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
                  {internalTransfersEnabled ? (isTransferPanelExpanded ? 'Feature unlocked' : 'Feature lock enabled') : 'Locked by admin'}
                </span>
                <Button
                  type="button"
                  variant={isTransferPanelExpanded ? 'ghost' : 'primary'}
                  onClick={handleToggleTransferPanel}
                  disabled={!internalTransfersEnabled}
                >
                  {!internalTransfersEnabled ? 'Locked by admin' : isTransferPanelExpanded ? 'Collapse transfer panel' : 'Expand transfer panel'}
                </Button>
              </div>
            </div>

            {!internalTransfersEnabled ? (
              <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-warning">
                Internal transfers are currently disabled. An admin must unlock this feature before funds can be moved between wallets.
              </p>
            ) : null}

            {isTransferPanelExpanded ? (
              <>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">From wallet</span>
                    <select className="input-base" value={transferFrom} onChange={(event) => setTransferFrom(event.target.value as WalletAccountType)}>
                      {walletTransferSources.map((value) => <option key={value} value={value}>{walletAccountLabels[value]}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">To wallet</span>
                    <select className="input-base" value={transferTo} onChange={(event) => setTransferTo(event.target.value as WalletAccountType)}>
                      {allowedTransferTargets.map((value) => <option key={value} value={value}>{walletAccountLabels[value]}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-2 md:col-span-2">
                    <span className="text-sm text-muted">Amount</span>
                    <input className="input-base" type="number" min="0.01" step="0.01" value={transferAmount} onChange={(event) => setTransferAmount(event.target.value)} />
                  </label>
                  <label className="grid gap-2 md:col-span-2">
                    <span className="text-sm text-muted">Note</span>
                    <input className="input-base" value={transferNote} onChange={(event) => setTransferNote(event.target.value)} />
                  </label>
                  <p className="md:col-span-2 text-xs text-muted">
                    {allowedTransferTargets.length ? `Valid destinations: ${allowedTransferTargets.map((value) => walletOperationalRules[value].label).join(', ')}` : 'This wallet cannot transfer funds.'}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button onClick={() => void handleTransfer()} disabled={isSubmitting || !internalTransfersEnabled}>
                    {isSubmitting ? 'Processing...' : 'Move funds'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => { setTransferAmount('25'); setTransferFrom('main'); setTransferTo('reward'); setTransferNote('Internal wallet transfer'); }}
                    disabled={!internalTransfersEnabled}
                  >
                    Reset transfer
                  </Button>
                </div>
              </>
            ) : null}
          </div>

          <div className="rounded-xl border border-foreground/10 bg-foreground/[0.03] p-4 shadow-soft">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm uppercase tracking-[0.2em] text-success">Audit snapshot</p>
                <h3 className="mt-2 text-xl font-semibold text-foreground">Latest wallet events</h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isAuditSnapshotExpanded}
                aria-controls="audit-snapshot-panel"
                onClick={() => setIsAuditSnapshotExpanded((current) => !current)}
              >
                {isAuditSnapshotExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {isAuditSnapshotExpanded ? (
              <div id="audit-snapshot-panel" className="mt-4 space-y-3 text-sm text-muted">
                {walletActivity.length ? walletActivity.map((item) => (
                  <div key={item.id} className="rounded-lg border border-foreground/10 bg-foreground/[0.04] p-3">
                    <p className="font-medium text-foreground">{item.entryType ?? item.transactionType ?? 'wallet event'}</p>
                    <p className="mt-1">{item.walletType ? `${item.walletType} wallet` : 'Wallet ledger'} {item.note ? `· ${item.note}` : ''}</p>
                    <p className="mt-1 text-xs text-muted">{formatCurrency(item.amount, item.currency ?? summary.currency)}{item.balanceAfter !== undefined ? ` · balance ${formatCurrency(item.balanceAfter, item.currency ?? summary.currency)}` : ''}</p>
                  </div>
                )) : <p className="text-sm text-muted">No wallet events yet.</p>}
              </div>
            ) : null}
          </div>
                </div>
      </Card>
      </div>
      ) : null}

      {activeTab === 'withdraw' ? (
      <div role="tabpanel" id="wallet-withdraw-panel" aria-labelledby="wallet-withdraw-tab" tabIndex={0} className="space-y-6">
          <Card id="withdrawal-request">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-2xl font-semibold text-foreground">Withdrawal request</h2>
                <p className="mt-1 text-sm text-muted">
                  Minimum {formatCurrency(settings?.minWithdrawal ?? 0, settings?.currency ?? 'USD')} | Maximum {formatCurrency(settings?.maxWithdrawal ?? 0, settings?.currency ?? 'USD')}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isWithdrawalRequestExpanded}
                aria-controls="withdrawal-request-panel"
                onClick={() => setIsWithdrawalRequestExpanded((current) => !current)}
              >
                {isWithdrawalRequestExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>

            {isWithdrawalRequestExpanded ? (
              <div id="withdrawal-request-panel">
                <div className="mt-4 space-y-4">
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Amount</span>
                    <input className="input-base" type="number" min={settings?.minWithdrawal ?? 0} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} />
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Withdrawal method</span>
                    <select className="input-base" value={method} onChange={(event) => setMethod(event.target.value as WalletWithdrawalMethod)}>
                      {supportedMethods.map((value) => <option key={value} value={value}>{withdrawalMethodLabels[value]}</option>)}
                    </select>
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Destination label</span>
                    <input className="input-base" value={destinationLabel} onChange={(event) => setDestinationLabel(event.target.value)} />
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Destination account or address</span>
                    <input className="input-base" value={destinationValue} onChange={(event) => setDestinationValue(event.target.value)} />
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Destination currency</span>
                    <select className="input-base" value={destinationCurrency} onChange={(event) => setDestinationCurrency(event.target.value)}>
                      {(settings?.exchangeRates ?? []).map((rate) => (
                        <option key={rate.currency} value={rate.currency}>{rate.currency}{rate.label ? ` - ${rate.label}` : ''}</option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Withdrawal date</span>
                    <input className="input-base" type="date" value={scheduledFor} onChange={(event) => setScheduledFor(event.target.value)} />
                    <p className="form-hint">This date is included in both the admin and user withdrawal notifications.</p>
                  </label>
                  <label className="grid gap-2">
                    <span className="text-sm text-muted">Note</span>
                    <textarea className="input-base min-h-24" value={note} onChange={(event) => setNote(event.target.value)} />
                  </label>
                </div>

                <div className="mt-4 rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 text-sm text-muted shadow-soft">
                  <p>Processing fee: {settings?.processingFeePercent ?? 0}%</p>
                  <p>Estimated fee: {formatCurrency(feePreview.fee, settings?.currency ?? 'USD')}</p>
                  <p>Estimated net payout: {formatCurrency(feePreview.net, settings?.currency ?? 'USD')}</p>
                </div>

                {statusMessage ? <p className="mt-3 text-sm text-accent">{statusMessage}</p> : null}

                <div className="mt-4 flex flex-wrap gap-3">
                  <Button onClick={() => void handleWithdraw()} disabled={isSubmitting}>
                    {isSubmitting ? 'Submitting...' : 'Request withdrawal'}
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setAmount('50');
                      setMethod(defaultWithdrawalMethod);
                      setDestinationCurrency(settings?.currency ?? 'USD');
                    }}
                  >
                    Reset form
                  </Button>
                </div>
              </div>
            ) : null}
          </Card>

          <Card>
            <h2 className="text-2xl font-semibold text-foreground">Payout receipt confirmation</h2>
            <p className="mt-1 text-sm text-muted">When a merchant marks payout as sent, confirm receipt here to finalize settlement.</p>
            <div className="mt-4 space-y-3">
              {receiptQueue.length ? receiptQueue.map((item) => (
                <div key={item.withdrawalRequestId} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 text-sm text-muted shadow-soft">
                  <div className="flex items-center justify-between gap-3">
                    <p className="font-medium text-foreground">{item.merchantName ?? item.merchantCode ?? 'Assigned merchant'}</p>
                    <span className="rounded-full border border-foreground/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
                      {item.workflowStateKey}
                    </span>
                  </div>
                  <p className="mt-2">Amount: {formatCurrency(item.netAmount || item.amount, item.currency)}</p>
                  <p>Payout sent: {formatDateTime(item.payoutSentAt)}</p>
                  <p>Reference: {item.payoutReference || '-'}</p>
                  <label className="mt-3 grid gap-2">
                    <span className="text-xs text-muted">Receipt note (optional)</span>
                    <textarea
                      className="input-base min-h-20"
                      value={receiptNotes[item.withdrawalRequestId] ?? ''}
                      onChange={(event) => setReceiptNotes((current) => ({ ...current, [item.withdrawalRequestId]: event.target.value }))}
                      placeholder="Add confirmation context"
                    />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-3">
                    <Button
                      onClick={() => void handleConfirmReceipt(item)}
                      disabled={isConfirmingReceipt || item.workflowStateKey !== 'user_receipt_pending'}
                    >
                      {isConfirmingReceipt ? 'Submitting...' : 'I have received payment'}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void handleReportNonReceipt(item)}
                      disabled={isReportingNonReceipt || item.workflowStateKey !== 'user_receipt_pending'}
                    >
                      {isReportingNonReceipt ? 'Submitting...' : 'Report non-receipt'}
                    </Button>
                  </div>
                </div>
              )) : <p className="text-sm text-muted">No payout receipts awaiting your confirmation.</p>}
            </div>
          </Card>
      </div>
      ) : null}

      {activeTab === 'history' ? (
      <div role="tabpanel" id="wallet-history-panel" aria-labelledby="wallet-history-tab" tabIndex={0} className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-2xl font-semibold text-foreground">Earnings breakdown</h2>
              <p className="mt-1 text-sm text-muted">Category totals derived from the wallet ledger.</p>
            </div>
            <div className="flex items-center gap-2">
              <div className="rounded-xl border border-foreground/10 bg-foreground/5 px-4 py-2 text-sm text-muted shadow-soft">
                Total earned: {formatCurrency(summary.earnings, summary.currency)}
              </div>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isEarningsBreakdownExpanded}
                aria-controls="earnings-breakdown-panel"
                onClick={() => setIsEarningsBreakdownExpanded((current) => !current)}
              >
                {isEarningsBreakdownExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
          </div>

          {isEarningsBreakdownExpanded ? (
            <div id="earnings-breakdown-panel">
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                  <p className="text-sm text-muted">Bonus rewards</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(summary.bonusRewards, summary.currency)}</p>
                </div>
                <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                  <p className="text-sm text-muted">Referral commissions</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(summary.referralCommissions, summary.currency)}</p>
                </div>
                <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                  <p className="text-sm text-muted">Cashback</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(summary.cashback, summary.currency)}</p>
                </div>
                <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                  <p className="text-sm text-muted">Promotional rewards</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(summary.promotionalRewards, summary.currency)}</p>
                </div>
                <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft md:col-span-2">
                  <p className="text-sm text-muted">Achievement rewards</p>
                  <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(summary.achievementRewards, summary.currency)}</p>
                </div>
              </div>

              <div className="mt-6 space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="text-sm text-muted">Credits</p>
                    <p className="mt-2 text-xl font-semibold text-success">{formatCurrency(walletFlow.credits, summary.currency)}</p>
                  </div>
                  <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="text-sm text-muted">Debits</p>
                    <p className="mt-2 text-xl font-semibold text-warning">{formatCurrency(walletFlow.debits, summary.currency)}</p>
                  </div>
                  <div className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="text-sm text-muted">Net flow</p>
                    <p className="mt-2 text-xl font-semibold text-foreground">{formatCurrency(walletFlow.netFlow, summary.currency)}</p>
                  </div>
                </div>
                <h3 className="text-lg font-semibold text-foreground">Recent wallet transactions</h3>
                <div className="space-y-3">
                  {transactions.length ? transactions.map((transaction) => (
                    <div key={transaction.id} className="flex flex-col gap-2 rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-foreground">{transaction.transactionType.replace(/_/g, ' ')}</p>
                        <p className="text-sm text-muted">{transaction.note ?? transaction.status}</p>
                      </div>
                      <div className="text-right text-sm text-muted">
                        <p className="font-medium text-foreground">{formatCurrency(transaction.amount, transaction.currency)}</p>
                        <p>Balance after {formatCurrency(transaction.balanceAfter, transaction.currency)}</p>
                      </div>
                    </div>
                  )) : <p className="text-sm text-muted">No wallet transactions yet.</p>}
                </div>
              </div>
            </div>
          ) : null}
        </Card>
        <div className="space-y-6">
          <Card>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-semibold text-foreground">Withdrawal history</h2>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isWithdrawalHistoryExpanded}
                aria-controls="withdrawal-history-panel"
                onClick={() => setIsWithdrawalHistoryExpanded((current) => !current)}
              >
                {isWithdrawalHistoryExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {isWithdrawalHistoryExpanded ? (
              <div id="withdrawal-history-panel" className="mt-4 space-y-3">
                {withdrawals.length ? withdrawals.map((request) => (
                  <div key={request.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 text-sm text-muted shadow-soft">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium text-foreground">{withdrawalMethodLabels[request.method]}</p>
                      <span className="rounded-full border border-foreground/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">
                        {request.status}
                      </span>
                    </div>
                    <p className="mt-2">{request.destinationLabel}</p>
                    <p>{formatCurrency(request.amount, request.currency)} | Fee {formatCurrency(request.processingFee, request.currency)}</p>
                    <p>Net {formatCurrency(request.netAmount, request.currency)}</p>
                  </div>
                )) : <p className="text-sm text-muted">No withdrawal requests yet.</p>}
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-semibold text-foreground">Transfer history</h2>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isTransferHistoryExpanded}
                aria-controls="transfer-history-panel"
                onClick={() => setIsTransferHistoryExpanded((current) => !current)}
              >
                {isTransferHistoryExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {isTransferHistoryExpanded ? (
              <div id="transfer-history-panel" className="mt-4 space-y-3">
                {filteredTransfers.length ? filteredTransfers.map((transfer) => (
                  <div key={transfer.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 text-sm text-muted shadow-soft">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-medium text-foreground">{transfer.transferCategory.replace(/_/g, ' ')}</p>
                      <span className="rounded-full border border-foreground/10 px-3 py-1 text-xs uppercase tracking-[0.18em] text-muted">{transfer.status}</span>
                    </div>
                    <p className="mt-2">{formatCurrency(transfer.amount, transfer.currency)}</p>
                    <p className="text-xs text-muted">{transfer.note ?? 'Wallet transfer'} · {transfer.fromWalletAccountId} → {transfer.toWalletAccountId}</p>
                  </div>
                )) : <p className="text-sm text-muted">No wallet transfers matched the current filters.</p>}
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-semibold text-foreground">Reward history</h2>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isRewardHistoryExpanded}
                aria-controls="reward-history-panel"
                onClick={() => setIsRewardHistoryExpanded((current) => !current)}
              >
                {isRewardHistoryExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {isRewardHistoryExpanded ? (
              <div id="reward-history-panel" className="mt-4 space-y-3 text-sm text-muted">
                {rewards.length ? rewards.map((item) => (
                  <div key={item.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="font-medium text-foreground">{item.action}</p>
                    <p>{formatCurrency(item.amount, item.currency)}</p>
                    <p>{item.reason ?? 'Reward entry recorded in the ledger.'}</p>
                  </div>
                )) : <p>No reward activity yet.</p>}
              </div>
            ) : null}
          </Card>

          <Card>
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-2xl font-semibold text-foreground">Wallet audit log</h2>
              <Button
                type="button"
                variant="ghost"
                aria-expanded={isWalletAuditLogExpanded}
                aria-controls="wallet-audit-log-panel"
                onClick={() => setIsWalletAuditLogExpanded((current) => !current)}
              >
                {isWalletAuditLogExpanded ? 'Collapse' : 'Expand'}
              </Button>
            </div>
            {isWalletAuditLogExpanded ? (
              <div id="wallet-audit-log-panel" className="mt-4 space-y-3 text-sm text-muted">
                {walletActivity.length ? walletActivity.map((item) => (
                  <div key={item.id} className="rounded-xl border border-foreground/10 bg-foreground/[0.04] p-4 shadow-soft">
                    <p className="font-medium text-foreground">{item.entryType ?? item.transactionType ?? 'Wallet update'}</p>
                    <p className="mt-1 text-muted">{item.note ?? 'Wallet update'}{item.walletType ? ` · ${item.walletType}` : ''}</p>
                    <p>{formatCurrency(item.amount, item.currency ?? summary.currency)} · {formatCurrency(item.balanceAfter, item.currency ?? summary.currency)}</p>
                  </div>
                )) : <p>No wallet transactions yet.</p>}
              </div>
            ) : null}
          </Card>
        </div>
      </div>
      ) : null}
    </div>
  );
}
