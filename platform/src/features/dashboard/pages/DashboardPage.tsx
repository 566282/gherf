import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AppPage } from '@/components/ui/AppPage';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { LoadingState } from '@/components/ui/DesignSystem';
import { RewardVaultWidget } from '@/components/ui/RewardVaultWidget';
import { useAuth } from '@/app/providers/AuthProvider';
import { emitDashboardTelemetry } from '@/lib/telemetry';
import { listNotifications, listRewardLedger, listWalletActivity } from '@/services/api/auth';
import { buildDefaultGamificationConfig, listGamificationConfig, type GamificationConfig } from '@/services/api/gamification';
import { listSupportTickets } from '@/services/api/support';
import { listWalletTransactions, listWithdrawalRequests } from '@/services/api/wallet';
import type { NotificationItem, RewardLedgerItem, WalletActivity } from '@/types/auth';
import type { SupportTicket, WalletTransaction, WithdrawalRequest } from '@/types';

interface DashboardMetrics {
  currentEarnings: number;
  pendingRewards: number;
  completedTasks: number;
  walletBalance: number;
  recentActivity: Array<{ id: string; title: string; amount: number; time: string; type: 'earn' | 'task' | 'referral' }>;
  recentNotifications: Array<{ id: string; title: string; message: string; type: NotificationItem['type']; isRead: boolean; createdAt: string }>;
  referralCount: number;
  referralEarnings: number;
  notificationCount: number;
  campaignHistory: Array<{ id: string; title: string; reward: number; status: 'completed' | 'processing' | 'failed'; completedAt: string }>;
  withdrawalRequests: Array<{ id: string; amount: number; method: string; status: 'pending' | 'processing' | 'completed' | 'rejected'; createdAt: string }>;
  supportTickets: Array<{ id: string; subject: string; category: string; priority: string; status: SupportTicket['status']; updatedAt: string }>;
  leaderboardSnapshot: {
    seasonName: string;
    seasonTheme: string;
    seasonEndsOn: string;
    activeModules: number;
    totalModules: number;
    leaderboardsEnabled: boolean;
  };
}

const RECENT_ACTIVITY_LIMIT = 20;
const ACTIVITY_BATCH_SIZE = 5;

function formatCurrency(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(value));
}

function formatTimeAgo(time: string): string {
  const date = new Date(time);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function mapRecentActivity(walletActivity: WalletActivity[], rewardLedger: RewardLedgerItem[]): DashboardMetrics['recentActivity'] {
  const walletEvents = walletActivity.map((item) => ({
    id: `wallet-${item.id}`,
    title: item.note ?? 'Wallet update',
    amount: Math.abs(item.amount),
    time: item.createdAt,
    type: item.amount >= 0 ? ('earn' as const) : ('task' as const),
  }));

  const rewardEvents = rewardLedger.map((item) => ({
    id: `reward-${item.id}`,
    title: item.reason ?? `Reward ${item.action}`,
    amount: Math.abs(item.amount),
    time: item.createdAt,
    type: 'referral' as const,
  }));

  return [...walletEvents, ...rewardEvents]
    .sort((left, right) => new Date(right.time).getTime() - new Date(left.time).getTime())
    .slice(0, RECENT_ACTIVITY_LIMIT);
}

function mapRecentNotifications(notifications: NotificationItem[]): DashboardMetrics['recentNotifications'] {
  return notifications.slice(0, 3).map((item) => ({
    id: item.id,
    title: item.title,
    message: item.message,
    type: item.type,
    isRead: item.isRead,
    createdAt: item.createdAt,
  }));
}

function mapCampaignHistory(rewardLedger: RewardLedgerItem[]): DashboardMetrics['campaignHistory'] {
  return rewardLedger.slice(0, 6).map((item) => ({
    id: item.id,
    title: item.reason ?? `Reward ${item.action}`,
    reward: item.amount,
    status: item.status === 'claimed' || item.status === 'approved' ? 'completed' : item.status === 'pending' ? 'processing' : 'failed',
    completedAt: item.createdAt,
  }));
}

function mapWithdrawalRequests(withdrawals: WithdrawalRequest[]): DashboardMetrics['withdrawalRequests'] {
  return withdrawals.slice(0, 6).map((item) => ({
    id: item.id,
    amount: item.amount,
    method: item.method.replace(/_/g, ' '),
    status: item.status === 'approved' || item.status === 'completed' ? 'completed' : item.status === 'processing' ? 'processing' : item.status === 'rejected' ? 'rejected' : 'pending',
    createdAt: item.createdAt,
  }));
}

function mapSupportTickets(tickets: SupportTicket[]): DashboardMetrics['supportTickets'] {
  return tickets.slice(0, 4).map((item) => ({
    id: item.id,
    subject: item.subject,
    category: item.category,
    priority: item.priority,
    status: item.status,
    updatedAt: item.updatedAt,
  }));
}

function mapDashboardData(
  walletTransactions: WalletTransaction[],
  withdrawalRequests: WithdrawalRequest[],
  rewardLedger: RewardLedgerItem[],
  walletActivity: WalletActivity[],
  notifications: NotificationItem[],
  supportTickets: SupportTicket[],
  gamificationConfig: GamificationConfig,
  profileBalance: { walletBalance: number; rewardBalance: number; unreadNotificationsCount: number; referralCode?: string; rewardHistoryCount?: number },
): DashboardMetrics {
  const pendingRewards = rewardLedger.filter((item) => item.status === 'pending').reduce((sum, item) => sum + item.amount, 0);
  const completedTasks = rewardLedger.filter((item) => item.status === 'approved' || item.status === 'claimed').length;
  const referralEarnings = walletTransactions
    .filter((transaction) => transaction.transactionType === 'referral_commission')
    .reduce((sum, transaction) => sum + Math.abs(transaction.amount), 0);

  const earnings = walletTransactions.reduce((sum, transaction) => {
    if (transaction.amount > 0) return sum + transaction.amount;
    return sum;
  }, 0);

  return {
    currentEarnings: earnings,
    pendingRewards,
    completedTasks,
    walletBalance: profileBalance.walletBalance,
    recentActivity: mapRecentActivity(walletActivity, rewardLedger),
    recentNotifications: mapRecentNotifications(notifications),
    referralCount: profileBalance.rewardHistoryCount ?? 0,
    referralEarnings,
    notificationCount: profileBalance.unreadNotificationsCount,
    campaignHistory: mapCampaignHistory(rewardLedger),
    withdrawalRequests: mapWithdrawalRequests(withdrawalRequests),
    supportTickets: mapSupportTickets(supportTickets),
    leaderboardSnapshot: {
      seasonName: gamificationConfig.seasonName,
      seasonTheme: gamificationConfig.seasonTheme,
      seasonEndsOn: gamificationConfig.seasonEndsOn,
      activeModules: Object.values(gamificationConfig.modules).filter((module) => module.enabled).length,
      totalModules: Object.keys(gamificationConfig.modules).length,
      leaderboardsEnabled: Boolean(gamificationConfig.modules.leaderboards?.enabled),
    },
  };
}

function formatRelativeTime(time: string): string {
  const date = new Date(time);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

export function DashboardPage(): JSX.Element {
  const { profile } = useAuth();
  const { data: dashboardQueryData, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['user-dashboard', profile?.id],
    queryFn: async () => {
      if (!profile) {
        throw new Error('Profile unavailable');
      }

      const [notificationsResult, rewardLedgerResult, walletActivityResult, walletTransactionsResult, withdrawalRequestsResult, supportTicketsResult, gamificationConfigResult] = await Promise.allSettled([
        listNotifications(profile.id),
        listRewardLedger(profile.id),
        listWalletActivity(profile.id),
        listWalletTransactions(profile.id, 20),
        listWithdrawalRequests(profile.id, 12),
        listSupportTickets(profile.id, 8),
        listGamificationConfig(),
      ]);

      const notifications = notificationsResult.status === 'fulfilled' ? notificationsResult.value : [];
      const rewardLedger = rewardLedgerResult.status === 'fulfilled' ? rewardLedgerResult.value : [];
      const walletActivity = walletActivityResult.status === 'fulfilled' ? walletActivityResult.value : [];
      const walletTransactions = walletTransactionsResult.status === 'fulfilled' ? walletTransactionsResult.value : [];
      const withdrawalRequests = withdrawalRequestsResult.status === 'fulfilled' ? withdrawalRequestsResult.value : [];
      const supportTickets = supportTicketsResult.status === 'fulfilled' ? supportTicketsResult.value : [];
      const gamificationConfig = gamificationConfigResult.status === 'fulfilled' ? gamificationConfigResult.value : buildDefaultGamificationConfig();

      return mapDashboardData(walletTransactions, withdrawalRequests, rewardLedger, walletActivity, notifications, supportTickets, gamificationConfig, {
        walletBalance: profile.walletBalance,
        rewardBalance: profile.rewardBalance,
        unreadNotificationsCount: profile.unreadNotificationsCount,
        referralCode: profile.referralCode,
        rewardHistoryCount: profile.rewardHistoryCount,
      });
    },
    enabled: Boolean(profile),
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const fallbackDashboardData = useMemo(() => {
    if (!profile) {
      return null;
    }

    return mapDashboardData([], [], [], [], [], [], buildDefaultGamificationConfig(), {
      walletBalance: profile.walletBalance,
      rewardBalance: profile.rewardBalance,
      unreadNotificationsCount: profile.unreadNotificationsCount,
      referralCode: profile.referralCode,
      rewardHistoryCount: profile.rewardHistoryCount,
    });
  }, [profile]);

  const dashboardViewData = dashboardQueryData ?? fallbackDashboardData;
  const [activeTab, setActiveTab] = useState<'overview' | 'activity' | 'insights'>('overview');
  const [activityFilter, setActivityFilter] = useState<'all' | 'earn' | 'task' | 'referral'>('all');
  const [activityQuery, setActivityQuery] = useState('');
  const [visibleActivityCount, setVisibleActivityCount] = useState(ACTIVITY_BATCH_SIZE);

  const filteredActivities = useMemo(() => {
    const items = dashboardViewData?.recentActivity ?? [];
    const query = activityQuery.trim().toLowerCase();

    return items.filter((activity) => {
      const matchesType = activityFilter === 'all' || activity.type === activityFilter;
      const matchesQuery = !query || activity.title.toLowerCase().includes(query);
      return matchesType && matchesQuery;
    });
  }, [activityFilter, activityQuery, dashboardViewData?.recentActivity]);

  const activitySlice = filteredActivities.slice(0, visibleActivityCount);
  const hasMoreActivity = filteredActivities.length > visibleActivityCount;

  const ticketStatusClass = (status: string): string => {
    if (status === 'completed' || status === 'resolved' || status === 'closed') return 'text-success';
    if (status === 'processing' || status === 'waiting_on_you' || status === 'pending' || status === 'open') return 'text-accent';
    return 'text-error';
  };

  if (!profile) {
    return (
      <div className="space-y-6">
        <Card className="border border-border bg-surface-elevated">
          <p className="text-sm uppercase tracking-[0.24em] text-success">Dashboard</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-foreground">Loading your dashboard...</h1>
          <p className="mt-2 text-muted">We’re preparing your account overview and activity feed.</p>
        </Card>
      </div>
    );
  }

  if (isLoading && !dashboardViewData) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-40" />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
        <div className="grid gap-6 xl:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (!dashboardViewData) {
    return <LoadingState label="Loading your dashboard..." className="min-h-[50vh]" />;
  }

  const supportLabel = dashboardViewData.supportTickets.length ? 'Support inbox' : 'Support tickets';

  return (
    <AppPage>
      {error ? (
        <Card className="border border-warning/30 bg-warning/10">
          <p className="text-sm font-medium text-warning">Some dashboard data is temporarily unavailable. Showing the latest available view.</p>
        </Card>
      ) : null}
      <Card>
        <PageHeader
          eyebrow="Dashboard"
          title="Earn at a glance"
          description="Track your earnings, complete recommended campaigns, and watch your wallet grow in real time."
          actions={
            <>
              <Link to="/app/tasks" className="rounded-full border border-border bg-surface-elevated px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:bg-accent-soft">
                Resume last task
              </Link>
              <Link to="/app/orders" className="rounded-full border border-border bg-surface-elevated px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:bg-accent-soft">
                Open orders and payments
              </Link>
              <Link to="/app/wallet" className="rounded-full border border-border bg-surface-elevated px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:bg-accent-soft">
                Claim reward
              </Link>
              <Link to="/app/profile" className="rounded-full border border-border bg-surface-elevated px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:bg-accent-soft">
                Open notifications inbox
              </Link>
              <button
                onClick={() => void refetch()}
                className="rounded-xl border border-border bg-surface-elevated px-4 py-2 text-sm text-muted transition hover:border-accent/40 hover:text-success"
              >
                {isFetching ? 'Refreshing…' : '↻ Refresh'}
              </button>
            </>
          }
        />
      </Card>

      <div
        role="tablist"
        aria-label="Dashboard sections"
        className="flex gap-2 rounded-2xl border border-border bg-surface-elevated p-1"
        onKeyDown={(e) => {
          const tabs = ['overview', 'activity', 'insights'] as const;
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
          document.getElementById(`dashboard-${nextTab}-tab`)?.focus();
        }}
      >
        {(['overview', 'activity', 'insights'] as const).map((tab) => (
          <button
            key={tab}
            id={`dashboard-${tab}-tab`}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            aria-controls={`dashboard-${tab}-panel`}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            className={`flex-1 rounded-xl px-3 py-2 text-sm font-medium capitalize transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${activeTab === tab ? 'bg-accent text-accent-foreground' : 'text-muted hover:text-foreground'}`}
          >
            {tab}
          </button>
        ))}
      </div>

      {profile?.id && activeTab === 'overview' ? <RewardVaultWidget userId={profile.id} /> : null}

      {activeTab === 'overview' ? (
        <div role="tabpanel" id="dashboard-overview-panel" aria-labelledby="dashboard-overview-tab" tabIndex={0} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        <Link to="/app/profile" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Profile</p>
            <p className="mt-2 text-2xl font-bold text-foreground">Account</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">Open profile →</p>
          </Card>
        </Link>
        <Link to="/app/wallet" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Wallet</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{formatCurrency(dashboardViewData.walletBalance)}</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">View wallet →</p>
          </Card>
        </Link>
        <Link to="/app/tasks" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Task center</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{dashboardViewData.completedTasks}</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">Open tasks →</p>
          </Card>
        </Link>
        <Link to="/app/wallet" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Rewards</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{formatCurrency(dashboardViewData.pendingRewards)}</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">Check earnings →</p>
          </Card>
        </Link>
        <Link to="/app/gamification" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Gamification</p>
            <p className="mt-2 text-2xl font-bold text-foreground">Level {profile.levelTier}</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">View achievements →</p>
          </Card>
        </Link>
        <Link to="/help-center" className="group block h-full">
          <Card className="h-full border border-border bg-surface-elevated transition group-hover:border-accent/40 group-hover:bg-accent-soft">
            <p className="text-xs uppercase tracking-[0.2em] text-success">Support</p>
            <p className="mt-2 text-2xl font-bold text-foreground">{dashboardViewData.supportTickets.length}</p>
            <p className="mt-3 text-sm text-accent transition group-hover:text-accent">Open help center →</p>
          </Card>
        </Link>
      </div>

      {/* Key metrics row */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card>
          <p className="text-xs uppercase tracking-[0.2em] text-success">Lifetime earnings</p>
          <p className="mt-2 text-3xl font-bold text-foreground">{formatCurrency(dashboardViewData.currentEarnings)}</p>
          <p className="mt-1 text-xs text-muted">All wallet credits</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-[0.2em] text-success">Pending rewards</p>
          <p className="mt-2 text-3xl font-bold text-accent">{formatCurrency(dashboardViewData.pendingRewards)}</p>
          <p className="mt-1 text-xs text-muted">Awaiting approval</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-[0.2em] text-success">Tasks completed</p>
          <p className="mt-2 text-3xl font-bold text-foreground">{dashboardViewData.completedTasks}</p>
          <p className="mt-1 text-xs text-muted">Approved and claimed rewards</p>
        </Card>
        <Card>
          <p className="text-xs uppercase tracking-[0.2em] text-success">Wallet balance</p>
          <p className="mt-2 text-3xl font-bold text-success">{formatCurrency(dashboardViewData.walletBalance)}</p>
          <Link to="/app/wallet" className="mt-1 text-xs text-accent hover:text-accent">
            View details →
          </Link>
        </Card>
      </div>
        </div>
      ) : null}

      {activeTab === 'activity' ? (
      <div role="tabpanel" id="dashboard-activity-panel" aria-labelledby="dashboard-activity-tab" tabIndex={0} className="grid gap-6 xl:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-foreground">{supportLabel}</h2>
              <p className="text-sm text-muted">Your latest support replies.</p>
            </div>
            <Link to="/help-center" className="text-sm text-accent hover:text-accent">Help center →</Link>
          </div>
          <div className="mt-4 space-y-3">
            {dashboardViewData.supportTickets.length ? dashboardViewData.supportTickets.map((ticket) => (
              <div key={ticket.id} className="rounded-lg border border-border bg-surface-elevated p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{ticket.subject}</p>
                    <p className="text-xs text-muted">{ticket.category} · {ticket.priority}</p>
                    <p className="text-xs text-muted">Updated {formatRelativeTime(ticket.updatedAt)}</p>
                  </div>
                  <span className={`text-xs uppercase tracking-[0.18em] ${ticketStatusClass(ticket.status)}`}>{ticket.status.replace(/_/g, ' ')}</span>
                </div>
              </div>
            )) : (
              <div className="rounded-lg border border-dashed border-border bg-surface-elevated p-4 text-sm text-muted">
                No support tickets yet.
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-foreground">Campaign history</h2>
          <div className="mt-4 space-y-3">
            {dashboardViewData.campaignHistory.length ? dashboardViewData.campaignHistory.map((campaign) => (
              <div key={campaign.id} className="flex items-center justify-between rounded-lg border border-border bg-surface-elevated p-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{campaign.title}</p>
                  <p className="text-xs text-muted">Completed {formatRelativeTime(campaign.completedAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-success">+{formatCurrency(campaign.reward)}</p>
                  <p className={`text-xs uppercase tracking-[0.18em] ${ticketStatusClass(campaign.status)}`}>{campaign.status}</p>
                </div>
              </div>
            )) : (
              <div className="rounded-lg border border-dashed border-border bg-surface-elevated p-4 text-sm text-muted">
                No campaign history yet.
              </div>
            )}
          </div>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-foreground">Withdrawal requests</h2>
          <div className="mt-4 space-y-3">
            {dashboardViewData.withdrawalRequests.length ? dashboardViewData.withdrawalRequests.map((request) => (
              <div key={request.id} className="flex items-center justify-between rounded-lg border border-border bg-surface-elevated p-3">
                <div>
                  <p className="text-sm font-medium text-foreground">{request.method}</p>
                  <p className="text-xs text-muted">Requested {formatRelativeTime(request.createdAt)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-foreground">{formatCurrency(request.amount)}</p>
                  <p className={`text-xs uppercase tracking-[0.18em] ${ticketStatusClass(request.status)}`}>{request.status}</p>
                </div>
              </div>
            )) : (
              <div className="rounded-lg border border-dashed border-border bg-surface-elevated p-4 text-sm text-muted">
                No withdrawal requests yet.
              </div>
            )}
          </div>
          <Link to="/app/wallet" className="mt-4 inline-block text-sm text-accent hover:text-accent">Manage withdrawals →</Link>
        </Card>
      </div>

      ) : null}

      {activeTab === 'insights' ? (
        <div role="tabpanel" id="dashboard-insights-panel" aria-labelledby="dashboard-insights-tab" tabIndex={0} className="space-y-6">
      {/* Notifications and goals */}
      <Card>
        <div>
          <h2 className="text-lg font-semibold text-foreground">More insights</h2>
          <p className="text-sm text-muted">Notifications, leaderboard, referrals, and progress snapshots.</p>
        </div>
      </Card>

      <div id="dashboard-insights-panel" className="grid gap-6 xl:grid-cols-3">
        <Card>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Notifications</h2>
            <span className="rounded-full bg-accent/20 px-2 py-1 text-xs text-accent">{dashboardViewData.notificationCount}</span>
          </div>
          <div className="mt-4 space-y-3">
            {dashboardViewData.recentNotifications.length ? dashboardViewData.recentNotifications.map((notification) => (
              <div key={notification.id} className="rounded-lg border border-border bg-surface-elevated p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-foreground">{notification.title}</p>
                    <p className="text-xs text-muted">{notification.message}</p>
                    <p className="text-xs text-muted">{formatRelativeTime(notification.createdAt)}</p>
                  </div>
                  <span className={`text-xs uppercase tracking-[0.18em] ${notification.isRead ? 'text-muted' : 'text-success'}`}>
                    {notification.type}
                  </span>
                </div>
              </div>
            )) : (
              <div className="rounded-lg border border-dashed border-border bg-surface-elevated p-4 text-sm text-muted">
                No notifications yet.
              </div>
            )}
          </div>
          <Link to="/app/profile" className="mt-4 inline-block text-sm text-accent hover:text-accent">Open profile notifications →</Link>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-foreground">Leaderboard</h2>
          <div className="mt-4 space-y-3">
            <div className="rounded-lg border border-border bg-surface-elevated p-3">
              <p className="text-xs uppercase tracking-[0.2em] text-success">Season</p>
              <p className="mt-2 text-sm font-medium text-foreground">{dashboardViewData.leaderboardSnapshot.seasonName}</p>
              <p className="text-xs text-muted">{dashboardViewData.leaderboardSnapshot.seasonTheme}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-success">Modules</p>
                <p className="mt-2 text-2xl font-bold text-foreground">{dashboardViewData.leaderboardSnapshot.activeModules}/{dashboardViewData.leaderboardSnapshot.totalModules}</p>
              </div>
              <div className="rounded-lg border border-border bg-surface-elevated p-3">
                <p className="text-xs uppercase tracking-[0.2em] text-success">Ends</p>
                <p className="mt-2 text-sm font-medium text-foreground">{formatDate(dashboardViewData.leaderboardSnapshot.seasonEndsOn)}</p>
                <p className="text-xs text-muted">{dashboardViewData.leaderboardSnapshot.leaderboardsEnabled ? 'Leaderboard active' : 'Leaderboard paused'}</p>
              </div>
            </div>
          </div>
          <Link to="/app/gamification" className="mt-4 inline-block text-sm text-accent hover:text-accent">View full leaderboard →</Link>
        </Card>

        <Card>
          <h2 className="text-lg font-semibold text-foreground">Referral performance</h2>
          <div className="mt-4 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted">Active referrals</span>
              <span className="text-2xl font-bold text-success">{dashboardViewData.referralCount}</span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm text-muted">Referral earnings</span>
              <span className="text-2xl font-bold text-foreground">{formatCurrency(dashboardViewData.referralEarnings)}</span>
            </div>
            <Link
              to="/app/profile"
              className="mt-4 inline-block text-sm text-accent hover:text-accent transition"
            >
              Share referral link →
            </Link>
          </div>
        </Card>
      </div>

        </div>
      ) : null}

      {activeTab === 'activity' ? (
      <div className="grid gap-6">
        <Card>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-foreground">History search</h2>
              <p className="text-sm text-muted">Search and filter recent activity across the user dashboard.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:w-[30rem]">
              <label className="grid gap-1">
                <span className="text-xs uppercase tracking-[0.18em] text-success">Search</span>
                <input
                  type="search"
                  value={activityQuery}
                  onChange={(event) => {
                    setActivityQuery(event.target.value);
                    setVisibleActivityCount(ACTIVITY_BATCH_SIZE);
                  }}
                  placeholder="Find an activity"
                  className="input-base bg-surface-elevated"
                />
              </label>
              <label className="grid gap-1">
                <span className="text-xs uppercase tracking-[0.18em] text-success">Filter</span>
                <select
                  value={activityFilter}
                  onChange={(event) => {
                    setActivityFilter(event.target.value as typeof activityFilter);
                    setVisibleActivityCount(ACTIVITY_BATCH_SIZE);
                  }}
                  className="input-base bg-surface-elevated"
                >
                  <option value="all">All types</option>
                  <option value="earn">Earnings</option>
                  <option value="task">Tasks</option>
                  <option value="referral">Referrals</option>
                </select>
              </label>
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {activitySlice.length ? activitySlice.map((activity) => (
              <div key={activity.id} className="flex items-center justify-between border-t border-border pt-3 first:border-t-0 first:pt-0">
                <div className="flex items-center gap-3">
                  <div
                    className={`h-2 w-2 rounded-full ${
                      activity.type === 'earn' ? 'bg-success' : activity.type === 'task' ? 'bg-info' : 'bg-accent'
                    }`}
                  />
                  <div>
                    <p className="text-sm text-foreground">{activity.title}</p>
                    <p className="text-xs text-muted">{formatTimeAgo(activity.time)}</p>
                  </div>
                </div>
                <span className="text-sm font-medium text-success">+{formatCurrency(activity.amount)}</span>
              </div>
            )) : (
              <p className="text-sm text-muted">
                {filteredActivities.length
                  ? 'No activity matches the current search.'
                  : 'No activity yet. Complete a task or earn a reward to populate this feed.'}
              </p>
            )}
          </div>
          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4 text-sm text-muted">
            <span>
              Showing {Math.min(activitySlice.length, filteredActivities.length)} of {filteredActivities.length}
            </span>
            <div className="flex gap-2">
              {hasMoreActivity ? (
                <button
                  type="button"
                  onClick={() => {
                    setVisibleActivityCount((count) => count + ACTIVITY_BATCH_SIZE);
                    emitDashboardTelemetry({
                      area: 'user',
                      action: 'show_more_activity',
                      metadata: { batchSize: ACTIVITY_BATCH_SIZE },
                    });
                  }}
                  className="rounded-full border border-border px-3 py-1.5 text-sm hover:border-accent/40 hover:text-success"
                >
                  Show more
                </button>
              ) : null}
              {visibleActivityCount > ACTIVITY_BATCH_SIZE && filteredActivities.length > ACTIVITY_BATCH_SIZE ? (
                <button
                  type="button"
                  onClick={() => {
                    setVisibleActivityCount(ACTIVITY_BATCH_SIZE);
                    emitDashboardTelemetry({
                      area: 'user',
                      action: 'show_less_activity',
                    });
                  }}
                  className="rounded-full border border-border px-3 py-1.5 text-sm hover:border-accent/40 hover:text-success"
                >
                  Show less
                </button>
              ) : null}
            </div>
          </div>
        </Card>
      </div>
      ) : null}
    </AppPage>
  );
}
