import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { requireAuthMiddleware } from '@/app/router/middleware';
import { UserRole } from '@/types';
import type { UserProfile } from '@/types/auth';

const { mockGetSession, mockFrom } = vi.hoisted(() => ({
  mockGetSession: vi.fn(),
  mockFrom: vi.fn(),
}));

const onboardingGateState = vi.hoisted(() => ({
  resolveOnboardingGate: vi.fn(),
}));

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    auth: {
      getSession: mockGetSession,
    },
    from: mockFrom,
  },
}));

vi.mock('@/services/api/onboardingGate', () => ({
  resolveOnboardingGate: onboardingGateState.resolveOnboardingGate,
}));

const authState = vi.hoisted(() => ({
  isLoading: false,
  isAuthenticated: true,
  profile: null as UserProfile | null,
  refreshProfile: vi.fn(),
}));

vi.mock('@/app/providers/AuthProvider', () => ({
  useAuth: () => authState,
}));

vi.mock('@/services/api/auth', () => ({
  resendVerificationEmail: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

import { ProtectedRoute } from '@/hooks/ProtectedRoute';
import { VerifyEmailPage } from '@/features/auth/pages/VerifyEmailPage';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const migration052 = readFileSync(path.join(migrationsDir, '052_sync_profile_on_email_confirmation.sql'), 'utf8');
const migration053 = readFileSync(path.join(migrationsDir, '053_backfill_confirmed_auth_users.sql'), 'utf8');

function buildProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'user-1',
    email: 'pending@example.com',
    fullName: 'Pending User',
    role: 'registered_user',
    status: 'pending_verification',
    isActive: false,
    isEmailVerified: false,
    twoFactorEnabled: false,
    referralCode: 'PENDING-USER',
    referredByCode: null,
    walletBalance: 0,
    rewardBalance: 0,
    rewardHistoryCount: 0,
    unreadNotificationsCount: 0,
    reputationScore: 0,
    levelLabel: 'Free',
    levelTier: 0,
    badges: [],
    lastLoginAt: null,
    ...overrides,
  };
}

function mockProfileRead(row: Record<string, unknown> | null, error: unknown = null): void {
  const maybeSingle = vi.fn().mockResolvedValue({ data: row, error });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  const select = vi.fn().mockReturnValue({ eq });
  const update = vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) });
  mockFrom.mockReturnValue({ select, update });
}

describe('email confirmation profile activation (migrations 052 and 053)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    onboardingGateState.resolveOnboardingGate.mockResolvedValue({
      blocked: false,
      reason: null,
      allowedModuleKeys: ['*'],
    });
    authState.profile = null;
  });

  it('migration 052 promotes a pending profile only when email_confirmed_at transitions to set', () => {
    expect(migration052).toContain('CREATE OR REPLACE FUNCTION public.handle_email_confirmation()');
    expect(migration052).toContain('IF OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL THEN');
    expect(migration052).toContain("SET status = 'active'::public.user_status");
    expect(migration052).toContain('is_active = TRUE');
    expect(migration052).toContain('is_email_verified = TRUE');
    expect(migration052).toContain("INSERT INTO public.user_activity_logs (user_id, event_type, metadata)");
    expect(migration052).toContain("'email_confirmed'");
    expect(migration052).toContain('DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users');
    expect(migration052).toContain('AFTER UPDATE OF email_confirmed_at ON auth.users');
    expect(migration052).toContain('EXECUTE FUNCTION public.handle_email_confirmation()');
  });

  it('migration 053 backfills confirmed auth users as active and keeps unconfirmed users pending', () => {
    expect(migration053).toContain('FROM auth.users u');
    expect(migration053).toContain("CASE WHEN u.email_confirmed_at IS NULL THEN 'pending_verification'::public.user_status ELSE 'active'::public.user_status END");
    expect(migration053).toContain('u.email_confirmed_at IS NOT NULL,');
    expect(migration053).toContain("COALESCE(NULLIF(u.raw_user_meta_data ->> 'role', '')::public.user_role, 'registered_user'::public.user_role)");
    expect(migration053).toContain('ON CONFLICT (id) DO UPDATE');
    expect(migration053).toContain('status = EXCLUDED.status');
    expect(migration053).toContain('is_active = EXCLUDED.is_active');
    expect(migration053).toContain('is_email_verified = EXCLUDED.is_email_verified');
  });

  it('blocks a pending_verification profile at the route middleware with a verify-email redirect', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1', email: 'pending@example.com', user_metadata: {}, app_metadata: {} } } },
      error: null,
    });
    mockProfileRead({
      id: 'user-1',
      role: 'registered_user',
      status: 'pending_verification',
      is_active: false,
    });

    const loader = requireAuthMiddleware([UserRole.REGISTERED_USER]);
    const result = await loader({ request: new Request('https://example.com/app') } as never);

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(302);
    expect((result as Response).headers.get('Location')).toBe('/verify-email');
  });

  it('allows an active profile after confirmation to pass the route middleware', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1', email: 'active@example.com', user_metadata: {}, app_metadata: {} } } },
      error: null,
    });
    mockProfileRead({
      id: 'user-1',
      role: 'registered_user',
      status: 'active',
      is_active: true,
    });

    const loader = requireAuthMiddleware([UserRole.REGISTERED_USER]);
    const result = await loader({ request: new Request('https://example.com/app') } as never);

    expect(result).toBeNull();
  });

  it('redirects suspended accounts to suspension before email verification checks', async () => {
    mockGetSession.mockResolvedValue({
      data: { session: { user: { id: 'user-1', email: 'suspended@example.com', user_metadata: {}, app_metadata: {} } } },
      error: null,
    });
    mockProfileRead({
      id: 'user-1',
      role: 'registered_user',
      status: 'suspended',
      is_active: false,
    });

    const loader = requireAuthMiddleware([UserRole.REGISTERED_USER]);
    const result = await loader({ request: new Request('https://example.com/app') } as never);

    expect(result).toBeInstanceOf(Response);
    expect((result as Response).status).toBe(302);
    expect((result as Response).headers.get('Location')).toBe('/suspension');
  });

  it('redirects a pending profile inside the client route guard instead of rendering the page', () => {
    authState.profile = buildProfile();

    render(
      <MemoryRouter initialEntries={['/app']}>
        <Routes>
          <Route path="/verify-email" element={<div>Verify email screen</div>} />
          <Route
            path="/app"
            element={
              <ProtectedRoute requiredRoles={[UserRole.REGISTERED_USER]}>
                <div>Protected content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Verify email screen')).toBeInTheDocument();
    expect(screen.queryByText('Protected content')).not.toBeInTheDocument();
  });

  it('renders an active profile after confirmation and allows protected content', () => {
    authState.profile = buildProfile({ status: 'active', isActive: true, isEmailVerified: true });

    render(
      <MemoryRouter initialEntries={['/app']}>
        <Routes>
          <Route path="/verify-email" element={<div>Verify email screen</div>} />
          <Route
            path="/app"
            element={
              <ProtectedRoute requiredRoles={[UserRole.REGISTERED_USER]}>
                <div>Protected content</div>
              </ProtectedRoute>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Protected content')).toBeInTheDocument();
  });

  it('shows the verify-email page with resend and status refresh controls', async () => {
    authState.profile = buildProfile();

    render(
      <MemoryRouter initialEntries={['/verify-email']}>
        <Routes>
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/app" element={<div>Dashboard screen</div>} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Confirm your email address')).toBeInTheDocument();
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resend confirmation email' }));
    expect(await screen.findByText('A fresh confirmation email has been sent to pending@example.com.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'I have confirmed my email' }));
    expect(await screen.findByText(/Account status refreshed/)).toBeInTheDocument();
    expect(authState.refreshProfile).toHaveBeenCalled();
  });
});
