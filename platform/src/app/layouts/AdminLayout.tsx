import { Outlet } from 'react-router-dom';
import { AdminNavigation } from '@/components/ui/AdminNavigation';
import { AdminSidebar } from '@/components/ui/AdminSidebar';
import { useEffect, useState } from 'react';

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);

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
