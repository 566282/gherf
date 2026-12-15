import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@/app/layouts/AdminLayout';

const permissionState = vi.hoisted(() => ({
  isAdmin: true,
}));

vi.mock('@/hooks/useAuth', () => ({
  usePermissions: () => permissionState,
}));

vi.mock('@/hooks/useLogout', () => ({
  useLogout: () => ({
    handleLogout: vi.fn(),
    isLoggingOut: false,
  }),
}));

describe('Admin shell smoke check', () => {
  beforeEach(() => {
    permissionState.isAdmin = true;
  });

  it('renders the admin shell and routed content together', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route
            path="/admin"
            element={<AdminLayout />}
          >
            <Route index element={<div>Admin shell smoke content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByText('Admin shell smoke content')).toBeInTheDocument();
    expect(screen.getByLabelText('Admin navigation')).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
  });

  it('closes the phone drawer when the viewport reaches desktop width', () => {
    const listeners: Array<(event: MediaQueryListEvent) => void> = [];
    const desktopQuery = {
      matches: false,
      media: '(min-width: 1024px)',
      onchange: null,
      addEventListener: (_type: string, listener: (event: MediaQueryListEvent) => void) => {
        listeners.push(listener);
      },
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    };
    vi.spyOn(window, 'matchMedia').mockReturnValue(desktopQuery as unknown as MediaQueryList);

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<div>Admin shell smoke content</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(document.body.style.overflow).toBe('hidden');

    act(() => {
      desktopQuery.matches = true;
      listeners.forEach((listener) => listener({ matches: true } as MediaQueryListEvent));
    });

    expect(document.body.style.overflow).toBe('');
    expect(screen.queryByRole('button', { name: 'Close navigation menu' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Admin navigation')).toBeInTheDocument();
  });
});