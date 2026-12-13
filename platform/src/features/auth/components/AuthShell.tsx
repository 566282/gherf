import type { PropsWithChildren } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { Card } from '@/components/ui/Card';

type AuthShellProps = PropsWithChildren<{
  eyebrow: string;
  title: string;
  description: string;
  size?: 'md' | 'lg';
}>;

export function AuthShell({ eyebrow, title, description, size = 'md', children }: AuthShellProps): JSX.Element {
  return (
    <div className="min-h-screen bg-hero text-foreground">
      <a href="#auth-content" className="skip-link">
        Skip to main content
      </a>

      <header className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-5 sm:px-6">
        <Link to="/" className="flex items-center gap-3 rounded-xl px-2 py-1 transition hover:bg-surface-elevated">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-accent text-sm font-bold text-accent-foreground">G</span>
          <span className="text-sm font-semibold text-foreground">Go4Wealth</span>
        </Link>
        <Link
          to="/"
          className="rounded-full border border-border bg-surface-elevated px-4 py-2 text-sm text-foreground transition hover:border-accent/40 hover:text-accent"
        >
          Back to home
        </Link>
      </header>

      <main id="auth-content" className="page-transition mx-auto w-full max-w-3xl px-4 pb-16 sm:px-6">
        <Card className={clsx('mx-auto w-full', size === 'lg' ? 'max-w-xl' : 'max-w-md')}>
          <p className="text-sm uppercase tracking-[0.24em] text-accent">{eyebrow}</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
          <p className="mt-2 text-sm text-muted">{description}</p>
          <div className="mt-6">{children}</div>
        </Card>
      </main>

      <footer className="mx-auto flex max-w-5xl flex-wrap items-center gap-4 px-4 pb-10 text-xs text-muted sm:px-6">
        <Link to="/privacy-policy" className="transition hover:text-foreground">Privacy policy</Link>
        <Link to="/terms" className="transition hover:text-foreground">Terms</Link>
        <Link to="/help-center" className="transition hover:text-foreground">Help center</Link>
        <span className="ml-auto">© {new Date().getFullYear()} Go4Wealth</span>
      </footer>
    </div>
  );
}
