import { Outlet } from 'react-router-dom';
import { AdminNavigation } from '@/components/ui/AdminNavigation';
import { AdminSidebar } from '@/components/ui/AdminSidebar';
import { useEffect, useState } from 'react';
import { supabase } from '@/services/supabase/client';
import { usePermissions } from '@/hooks/useAuth';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [badges, setBadges] = useState<Record<string, number>>({});
  const permissions = usePermissions();

  useEffect(() => {
    let cancelled = false;
    if (!permissions.isAdmin) {
      return;
    }

    const loadCounts = async () => {
      try {
        const results = await Promise.all([
          supabase.from('withdrawal_requests').select('id', { count: 'exact', head: true }).in('status', ['pending', 'pending_compliance', 'held', 'held_compliance']),
          supabase.from('support_tickets').select('id', { count: 'exact', head: true }).in('status', ['open', 'waiting_on_you']),
          supabase.from('business_onboarding_requests').select('id', { count: 'exact', head: true }).in('status', ['submitted', 'in_review']),
          supabase.from('compliance_appeals').select('id', { count: 'exact', head: true }).in('state', ['submitted', 'fee_pending', 'in_review']),
          supabase.from('compliance_suspension_notices').select('id', { count: 'exact', head: true }).eq('notice_state', 'active'),
        ]);
        if (cancelled) return;
        if (results.some((result) => result.error)) return;
        setBadges({
          'Withdrawal Approval': results[0].count ?? 0,
          'Support Tickets': results[1].count ?? 0,
          'Business Verification': results[2].count ?? 0,
          'Appeals Management': results[3].count ?? 0,
          'Suspension Cases': results[4].count ?? 0,
        });
      } catch {
        // ignore; badges stay empty
      }
    };
    void loadCounts();
    const interval = window.setInterval(() => void loadCounts(), 60000);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [permissions.isAdmin]);

  // The drawer exists only below lg. Close it at the breakpoint so no scroll lock or focus trap remains.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setDrawerOpen(false);
    };

    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  useEffect(() => {
    if (!drawerOpen) return;

    const drawer = document.getElementById('admin-sidebar');
    const previousFocus = document.activeElement as HTMLElement | null;
    const bodyOverflow = document.body.style.overflow;

    const focusableInDrawer = () =>
      Array.from(drawer?.querySelectorAll<HTMLElement>('a[href], button:not([disabled])') ?? []).filter(
        (element) => element.getClientRects().length > 0,
      );

    document.body.style.overflow = 'hidden';
    focusableInDrawer()[0]?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
        return;
      }

      if (event.key !== 'Tab') return;

      const focusable = focusableInDrawer();
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = bodyOverflow;
      // Do not send focus to an element that is now hidden, such as the phone-only toggle.
      if (previousFocus && previousFocus.getClientRects().length > 0) previousFocus.focus();
    };
  }, [drawerOpen]);

  return (
    <div data-admin-shell="true" className="flex h-screen bg-background text-foreground">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      <AdminSidebar
        open={sidebarOpen}
        onToggle={() => setSidebarOpen((current) => !current)}
        mobileOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        badges={badges}
      />
      {drawerOpen ? (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setDrawerOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 lg:hidden"
        />
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <AdminNavigation onOpenMenu={() => setDrawerOpen(true)} menuOpen={drawerOpen} />
        <main id="main-content" data-admin-main="true" className="flex-1 overflow-auto px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
