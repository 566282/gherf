import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  notifyRewardVaultMilestones,
  releasePromotionalReward,
  runPromotionalRewardOperations,
} from '@/services/api/promotionalRewards';

const supabaseState = vi.hoisted(() => ({
  rpc: vi.fn(),
}));

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    rpc: supabaseState.rpc,
  },
}));

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const migration074 = readFileSync(
  path.join(migrationsDir, '074_reward_vault_milestone_notifications.sql'),
  'utf8',
);
const migration075 = readFileSync(
  path.join(migrationsDir, '075_reward_vault_operations_automation.sql'),
  'utf8',
);

describe('reward vault milestone notifications', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
  });

  it('dispatches vault milestones through the server-side RPC and returns the sent count', async () => {
    supabaseState.rpc.mockResolvedValue({
      data: { ok: true, sent_count: 2, events: [] },
      error: null,
    });

    const sent = await notifyRewardVaultMilestones('user-1');

    expect(sent).toBe(2);
    expect(supabaseState.rpc).toHaveBeenCalledWith('promotional_reward_notify_milestones', {
      p_user_id: 'user-1',
    });
  });

  it('returns zero when the milestone RPC reports a non-ok payload', async () => {
    supabaseState.rpc.mockResolvedValue({ data: { ok: false, error: 'user_required' }, error: null });

    await expect(notifyRewardVaultMilestones('user-1')).resolves.toBe(0);
  });

  it('propagates milestone RPC errors so callers can ignore them', async () => {
    supabaseState.rpc.mockResolvedValue({ data: null, error: new Error('network') });

    await expect(notifyRewardVaultMilestones('user-1')).rejects.toThrow('network');
  });

  it('releases a reward through the server RPC that dispatches the unlocked milestone', async () => {
    supabaseState.rpc.mockResolvedValue({ data: { ok: true }, error: null });

    const result = await releasePromotionalReward('reservation-1', 'user-1');

    expect(result).toEqual({ ok: true });
    expect(supabaseState.rpc).toHaveBeenCalledTimes(1);
    expect(supabaseState.rpc).toHaveBeenCalledWith('promotional_reward_release', {
      p_reservation_id: 'reservation-1',
      p_user_id: 'user-1',
    });
  });

  it('returns a release failure from the server RPC', async () => {
    supabaseState.rpc.mockResolvedValue({ data: { ok: false, error: 'requirements_incomplete' }, error: null });

    await expect(releasePromotionalReward('reservation-1', 'user-1')).resolves.toEqual({
      ok: false,
      error: 'requirements_incomplete',
    });
  });

  it('runs reward vault operations through the server RPC and returns the result', async () => {
    const resultPayload = {
      ok: true,
      batch_size: 250,
      expired_count: 2,
      users_checked: 5,
      milestones_sent: 3,
    };
    supabaseState.rpc.mockResolvedValue({ data: resultPayload, error: null });

    await expect(runPromotionalRewardOperations(250)).resolves.toEqual(resultPayload);
    expect(supabaseState.rpc).toHaveBeenCalledWith('promotional_reward_run_ops', {
      p_batch_size: 250,
    });
  });
});

describe('reward vault milestone notification migration (074)', () => {
  it('creates a server-side dedupe table with unique reservation and milestone pairs', () => {
    expect(migration074).toContain('CREATE TABLE IF NOT EXISTS promotional_reward_milestone_notifications');
    expect(migration074).toContain("milestone IN ('step_remaining', 'expiring_soon', 'unlocked')");
    expect(migration074).toContain('UNIQUE (reservation_id, milestone)');
    expect(migration074).toContain('ALTER TABLE promotional_reward_milestone_notifications ENABLE ROW LEVEL SECURITY');
    expect(migration074).toContain('reward_milestone_notifications_select_own_or_admin');
    expect(migration074).toContain('reward_milestone_notifications_manage_admin');
  });

  it('dedupes milestone dispatches and queues in-app, email, and push notifications', () => {
    expect(migration074).toContain('CREATE OR REPLACE FUNCTION public.promotional_reward_dispatch_milestone');
    expect(migration074).toContain('ON CONFLICT (reservation_id, milestone) DO NOTHING');
    expect(migration074).toContain("ARRAY['in_app', 'email', 'push']");
    expect(migration074).toContain("v_template_key := 'reward_vault_step_remaining'");
    expect(migration074).toContain("v_template_key := 'reward_vault_expiring_soon'");
    expect(migration074).toContain("v_template_key := 'reward_vault_unlocked'");
    expect(migration074).toContain('INSERT INTO notification_queue');
  });

  it('defines the milestone RPC with server-side step and expiry selection', () => {
    expect(migration074).toContain('CREATE OR REPLACE FUNCTION public.promotional_reward_notify_milestones');
    expect(migration074).toContain('p_user_id UUID DEFAULT auth.uid()');
    expect(migration074).toContain("INTERVAL '24 hours'");
    expect(migration074).toContain('v_incomplete_count = 1');
    expect(migration074).toContain("v_next_blocking_step IS DISTINCT FROM 'not_expired'");
    expect(migration074).toContain("public.promotional_reward_dispatch_milestone(v_reservation.id, p_user_id, 'expiring_soon')");
    expect(migration074).toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_notify_milestones(UUID) TO authenticated');
  });

  it('keeps the dispatch helper internal and guards release and notify callers', () => {
    expect(migration074).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_dispatch_milestone(UUID, UUID, TEXT) FROM PUBLIC');
    expect(migration074).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_dispatch_milestone(UUID, UUID, TEXT) FROM anon, authenticated, service_role');
    expect(migration074).not.toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_dispatch_milestone');
    expect(migration074).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_notify_milestones(UUID) FROM anon, authenticated, service_role');
    expect(migration074).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_release(UUID, UUID) FROM PUBLIC');
    expect(migration074).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_release(UUID, UUID) FROM anon, authenticated, service_role');
    expect(migration074).toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_notify_milestones(UUID) TO authenticated');
    expect(migration074).toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_release(UUID, UUID) TO authenticated');
    expect(migration074.match(/auth\.uid\(\) <> p_user_id/g)?.length).toBe(2);
  });

  it('returns zero from the dispatch helper for a null milestone', () => {
    expect(migration074).toContain("IF p_milestone IS NULL OR p_milestone NOT IN ('step_remaining', 'expiring_soon', 'unlocked') THEN");
  });

  it('dispatches the unlocked milestone from the release RPC without blocking release', () => {
    expect(migration074).toContain('CREATE OR REPLACE FUNCTION public.promotional_reward_release');
    expect(migration074).toContain("public.promotional_reward_dispatch_milestone(v_reservation.id, p_user_id, 'unlocked')");
    expect(migration074).toContain('WHEN others THEN');
    expect(migration074).toContain('A milestone notification must not block reward release.');
  });
});

describe('reward vault operations migration (075)', () => {
  it('defines the operations RPC with expiry and reminder sweeps', () => {
    expect(migration075).toContain('CREATE INDEX IF NOT EXISTS idx_reward_reservations_ops_active_expiry');
    expect(migration075).toContain('CREATE OR REPLACE FUNCTION public.promotional_reward_run_ops');
    expect(migration075).toContain('p_batch_size INTEGER DEFAULT 200');
    expect(migration075).toContain('auth.uid() IS NOT NULL AND NOT public.is_super_admin()');
    expect(migration075).toContain('FOR UPDATE SKIP LOCKED');
    expect(migration075).toContain('SET status = \'expired\'');
    expect(migration075).toContain("prq.requirement_key = 'not_expired'");
    expect(migration075).toContain("SET requirement_status = 'failed'");
    expect(migration075).toContain("'reward_expired'");
    expect(migration075).toContain("milestone = 'expiring_soon'");
    expect(migration075).toContain("milestone = 'step_remaining'");
    expect(migration075).toContain('overdue.user_id = prr.user_id');
    expect(migration075).toContain('overdue.expires_at <= CURRENT_TIMESTAMP');
    expect(migration075).toContain('public.promotional_reward_notify_milestones(v_user_id)');
  });

  it('restricts operations RPC grants to authenticated and service_role', () => {
    expect(migration075).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_run_ops(INTEGER) FROM PUBLIC');
    expect(migration075).toContain('REVOKE ALL ON FUNCTION public.promotional_reward_run_ops(INTEGER) FROM anon, authenticated, service_role');
    expect(migration075).toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_run_ops(INTEGER) TO authenticated');
    expect(migration075).toContain('GRANT EXECUTE ON FUNCTION public.promotional_reward_run_ops(INTEGER) TO service_role');
  });
});
