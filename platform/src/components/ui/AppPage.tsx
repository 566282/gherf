import type { PropsWithChildren } from 'react';
import clsx from 'clsx';

interface AppPageProps {
  className?: string;
}

/** Page frame for the app shell. The shell supplies the padding, so a page adds none. */
export function AppPage({ children, className }: PropsWithChildren<AppPageProps>): JSX.Element {
  return <div className={clsx('mx-auto w-full max-w-7xl space-y-6', className)}>{children}</div>;
}
