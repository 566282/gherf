import { useState } from 'react';
import type { ReactNode } from 'react';
import clsx from 'clsx';
import { EmptyState } from '@/components/ui/DesignSystem';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
}

interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  keyExtractor: (row: T) => string;
  pageSize?: number;
  isLoading?: boolean;
  loadingLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  className?: string;
}

export function DataTable<T>({
  columns,
  rows,
  keyExtractor,
  pageSize = 10,
  isLoading = false,
  loadingLabel = 'Loading…',
  emptyTitle = 'No records found.',
  emptyDescription,
  className,
}: DataTableProps<T>): JSX.Element {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * pageSize;
  const pageRows = rows.slice(start, start + pageSize);

  if (isLoading) {
    return (
      <div className={clsx('rounded-2xl border border-border bg-surface p-6', className)}>
        <p className="text-sm text-muted">{loadingLabel}</p>
      </div>
    );
  }

  if (!rows.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className={clsx('space-y-4', className)}>
      <div className="hidden overflow-x-auto rounded-2xl border border-border bg-surface md:block">
        <table className="min-w-full divide-y divide-border text-sm">
          <thead className="bg-surface-elevated">
            <tr>
              {columns.map((column) => (
                <th key={column.key} className={clsx('px-4 py-3 text-left font-medium text-muted', column.className)}>
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {pageRows.map((row) => (
              <tr key={keyExtractor(row)} className="transition hover:bg-surface-elevated/60">
                {columns.map((column) => (
                  <td key={column.key} className={clsx('px-4 py-3 text-foreground', column.className)}>
                    {column.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-3 md:hidden">
        {pageRows.map((row) => (
          <div key={keyExtractor(row)} className="rounded-2xl border border-border bg-surface p-4">
            <dl className="space-y-2">
              {columns.map((column) => (
                <div key={column.key} className="flex items-start justify-between gap-3">
                  <dt className="text-xs font-medium uppercase tracking-wide text-muted">{column.header}</dt>
                  <dd className="text-right text-sm text-foreground">{column.cell(row)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>

      {totalPages > 1 ? (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={currentPage === 1}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-foreground transition hover:border-accent/40 disabled:opacity-40"
          >
            Prev
          </button>
          {Array.from({ length: totalPages }, (_, index) => index + 1)
            .filter((value) => value === 1 || value === totalPages || Math.abs(value - currentPage) <= 1)
            .map((value, index, list) => (
              <span key={value} className="flex items-center gap-2">
                {index > 0 && value - list[index - 1] > 1 ? <span className="text-muted">…</span> : null}
                <button
                  type="button"
                  onClick={() => setPage(value)}
                  className={clsx(
                    'rounded-lg border px-3 py-1.5 text-sm transition',
                    value === currentPage
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-border bg-surface text-foreground hover:border-accent/40',
                  )}
                >
                  {value}
                </button>
              </span>
            ))}
          <button
            type="button"
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
            disabled={currentPage === totalPages}
            className="rounded-lg border border-border bg-surface px-3 py-1.5 text-sm text-foreground transition hover:border-accent/40 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
