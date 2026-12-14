import { Link, useLocation } from 'react-router-dom';
import { useMemo, useState } from 'react';
import clsx from 'clsx';
import { usePermissions } from '@/hooks/useAuth';

interface AdminSidebarProps {
  open: boolean;
  onToggle?: () => void;
  mobileOpen?: boolean;
  onClose?: () => void;
  badges?: Record<string, number>;
}

type MenuItem = {
  label: string;
  path: string;
  hash?: string;
  adminOnly?: boolean;
  badge?: number;
};

type NavGroup = {
  label: string;
  items: MenuItem[];
};

export function AdminSidebar({ open, onToggle, mobileOpen = false, onClose, badges }: AdminSidebarProps) {
  const location = useLocation();
  const permissions = usePermissions();
  const [query, setQuery] = useState('');
  const showLabels = open || mobileOpen;

  const groups: NavGroup[] = [
    {
      label: 'Dashboard',
      items: [
        { label: 'Overview', path: '/admin', hash: 'overview' },
        { label: 'Operations', path: '/admin', hash: 'operations' },
        { label: 'Finance', path: '/admin', hash: 'finance' },
        { label: 'Insights', path: '/admin', hash: 'insights' },
        { label: 'Trust', path: '/admin', hash: 'trust' },
        { label: 'Content', path: '/admin', hash: 'content' },
        { label: 'Platform', path: '/admin', hash: 'platform' },
      ],
    },
    {
      label: 'Analytics & Ads',
      items: [
        { label: 'Dashboard Analytics', path: '/admin/dashboard-analytics', adminOnly: true },
        { label: 'Ad Management', path: '/admin/ad-management', adminOnly: true },
        { label: 'Ad Platform', path: '/admin/ad-platform', adminOnly: true },
        { label: 'Analytics', path: '/admin/analytics', adminOnly: true },
      ],
    },
    {
      label: 'Rewards & Referrals',
      items: [
        { label: 'Reward Settings', path: '/admin/reward-settings', adminOnly: true },
        { label: 'Reward Multiplier', path: '/admin/membership-multiplier', adminOnly: true },
        { label: 'Referral Settings', path: '/admin/referral-settings', adminOnly: true },
      ],
    },
    {
      label: 'Risk & Compliance',
      items: [
        { label: 'Fraud Detection', path: '/admin/fraud-detection', adminOnly: true },
        { label: 'Reports', path: '/admin/reports', adminOnly: true },
        { label: 'Withdrawal Approval', path: '/admin/withdrawal-approval', adminOnly: true },
        { label: 'Wallet Management', path: '/admin/wallet', adminOnly: true },
        { label: 'P2P Merchants', path: '/admin/p2p-merchants', adminOnly: true },
        { label: 'P2P Disputes', path: '/admin/p2p-disputes', adminOnly: true },
        { label: 'P2P Risk Console', path: '/admin/p2p-risk', adminOnly: true },
        { label: 'Compliance Policies', path: '/admin/compliance-policies', adminOnly: true },
        { label: 'Compliance Dashboard', path: '/admin/compliance-dashboard', adminOnly: true },
        { label: 'Withdrawal Compliance', path: '/admin/withdrawal-compliance', adminOnly: true },
        { label: 'Appeals Management', path: '/admin/appeals-management', adminOnly: true },
        { label: 'Suspension Cases', path: '/admin/suspension-cases', adminOnly: true },
      ],
    },
    {
      label: 'Membership',
      items: [
        { label: 'Membership Plans', path: '/admin/membership-plans', adminOnly: true },
        { label: 'Membership Benefits', path: '/admin/membership-benefits', adminOnly: true },
        { label: 'Membership Rules', path: '/admin/membership-rules', adminOnly: true },
        { label: 'Membership Workflow', path: '/admin/membership-workflow', adminOnly: true },
        { label: 'Membership Fees', path: '/admin/membership-fees', adminOnly: true },
        { label: 'Membership Analytics', path: '/admin/membership-analytics', adminOnly: true },
      ],
    },
    {
      label: 'Classroom',
      items: [
        { label: 'Classroom Ops', path: '/admin/classroom-ops', adminOnly: true },
        { label: 'Classroom Catalog', path: '/admin/classroom-catalog', adminOnly: true },
        { label: 'Classroom Providers', path: '/admin/classroom-providers', adminOnly: true },
        { label: 'Classroom Course Builder', path: '/admin/classroom-course-builder', adminOnly: true },
        { label: 'Classroom Fraud Review', path: '/admin/classroom-fraud-review', adminOnly: true },
        { label: 'Classroom Analytics', path: '/admin/classroom-analytics', adminOnly: true },
      ],
    },
    {
      label: 'Tasks & Comms',
      items: [
        { label: 'Task Engine', path: '/admin/task-engine', adminOnly: true },
        { label: 'Communications', path: '/admin/communications', adminOnly: true },
        { label: 'Notification Center', path: '/admin/notification-center', adminOnly: true },
        { label: 'Support Tickets', path: '/admin/support-tickets', adminOnly: true },
      ],
    },
    {
      label: 'Content',
      items: [
        { label: 'CMS', path: '/admin/cms', adminOnly: true },
        { label: 'Email Templates', path: '/admin/email-templates', adminOnly: true },
        { label: 'Social Platforms', path: '/admin/social-platforms', adminOnly: true },
        { label: 'Gamification', path: '/admin/gamification', adminOnly: true },
      ],
    },
    {
      label: 'Users & Audit',
      items: [
        { label: 'Business Verification', path: '/admin/verification', adminOnly: true },
        { label: 'Users', path: '/admin/users', adminOnly: true },
        { label: 'Permissions', path: '/admin/permissions', adminOnly: true },
        { label: 'Audit Logs', path: '/admin/audit-logs', adminOnly: true },
      ],
    },
    {
      label: 'Platform',
      items: [
        { label: 'System Settings', path: '/admin/system-settings', adminOnly: true },
      ],
    },
  ];

  const filteredGroups = useMemo(() => {
    const term = query.trim().toLowerCase();
    return groups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => {
          if (item.adminOnly && !permissions.isAdmin) return false;
          if (!term) return true;
          return item.label.toLowerCase().includes(term);
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [groups, permissions.isAdmin, query]);

  return (
    <aside
      id="admin-sidebar"
      aria-label="Admin navigation"
      className={clsx(
        'fixed inset-y-0 left-0 z-40 flex w-72 shrink-0 flex-col overflow-y-auto overscroll-contain border-r border-border bg-surface transition-transform duration-300',
        'lg:static lg:z-auto lg:w-auto lg:translate-x-0 lg:visible lg:bg-surface/80',
        mobileOpen ? 'translate-x-0' : 'invisible -translate-x-full',
      )}
    >
      <div className="flex items-center justify-between p-4">
        <span className="text-xl font-bold text-accent">{showLabels ? 'Admin' : 'A'}</span>
        {onToggle && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
            className="ml-auto hidden rounded text-accent transition hover:text-success focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent lg:inline-block"
          >
            {open ? '←' : '→'}
          </button>
        )}
      </div>

      {showLabels ? (
        <div className="px-3 pb-2">
          <label className="sr-only" htmlFor="admin-nav-search">Search navigation</label>
          <input
            id="admin-nav-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search pages..."
            className="w-full rounded-lg border border-border bg-surface-elevated px-3 py-2 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
        </div>
      ) : null}

      <nav aria-label="Admin" className="safe-area-bottom space-y-4 px-2 py-4">
        {filteredGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {showLabels ? (
              <p className="px-4 text-xs font-semibold uppercase tracking-[0.2em] text-muted">{group.label}</p>
            ) : null}
            {group.items.map((item) => {
              const active = item.hash
                ? location.pathname === item.path && location.hash === `#${item.hash}`
                : location.pathname === item.path || location.pathname.startsWith(item.path + '/');
              const to = item.hash ? { pathname: item.path, hash: `#${item.hash}` } : item.path;
              return (
                <Link
                  key={item.hash ? `${item.path}#${item.hash}` : item.path}
                  to={to}
                  onClick={onClose}
                  aria-label={!showLabels ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'flex items-center justify-between rounded-lg px-4 py-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
                    active
                      ? 'bg-accent-soft text-accent font-medium'
                      : 'text-foreground hover:bg-accent-soft hover:text-accent',
                  )}
                >
                  <span>{showLabels ? item.label : <span aria-hidden="true">{item.label.charAt(0)}</span>}</span>
                  {showLabels && (typeof item.badge === 'number' || (badges && typeof badges[item.label] === 'number')) ? (
                    <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
                      {typeof item.badge === 'number' ? item.badge : badges![item.label]}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </div>
        ))}
        {filteredGroups.length === 0 ? (
          <p className="px-4 py-3 text-sm text-muted">No pages match your search.</p>
        ) : null}
      </nav>
    </aside>
  );
}
