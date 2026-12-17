import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  buildDefaultRetryPolicies,
  computeNotificationRetryDelaySeconds,
  sendAdminPaymentNotification,
} from '@/services/api/communications';

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    rpc: rpcMock,
  },
}));

describe('sendAdminPaymentNotification', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('calls the notify_super_admins rpc and returns the inserted count', async () => {
    rpcMock.mockResolvedValueOnce({ data: 3, error: null });

    const result = await sendAdminPaymentNotification({
      amount: 1250,
      currency: 'USD',
      source: 'deposit',
      title: 'Business deposit posted',
      message: 'A reserve deposit was recorded.',
      metadata: { businessId: 'biz-1' },
    });

    expect(rpcMock).toHaveBeenCalledWith('notify_super_admins', {
      p_title: 'Business deposit posted',
      p_message: 'A reserve deposit was recorded.',
      p_type: 'info',
      p_channel: 'in_app',
      p_category: 'transactional',
      p_template_key: null,
      p_metadata: {
        source: 'deposit',
        amount: 1250,
        currency: 'USD',
        businessId: 'biz-1',
      },
    });
    expect(result).toBe(3);
  });

  it('throws if the rpc fails', async () => {
    rpcMock.mockResolvedValueOnce({ data: null, error: new Error('rpc failed') });

    await expect(
      sendAdminPaymentNotification({
        amount: 50,
        source: 'payment',
      }),
    ).rejects.toThrow('rpc failed');
  });
});

describe('notification retry backoff policy', () => {
  const policy = { baseDelaySeconds: 60, backoffMultiplier: 2, maxDelaySeconds: 3600 };

  it('computes exponential delay per attempt and caps at max delay', () => {
    expect(computeNotificationRetryDelaySeconds(1, policy)).toBe(60);
    expect(computeNotificationRetryDelaySeconds(2, policy)).toBe(120);
    expect(computeNotificationRetryDelaySeconds(3, policy)).toBe(240);
    expect(computeNotificationRetryDelaySeconds(10, policy)).toBe(3600);
  });

  it('builds default per-channel policies for all communication channels', () => {
    const policies = buildDefaultRetryPolicies();
    const channels = policies.map((entry) => entry.channel);

    expect(channels).toEqual(['in_app', 'email', 'push', 'sms', 'whatsapp', 'telegram']);
    expect(policies.find((entry) => entry.channel === 'email')).toMatchObject({
      maxRetries: 5,
      baseDelaySeconds: 60,
      backoffMultiplier: 2,
      maxDelaySeconds: 3600,
      isEnabled: true,
    });
  });
});
