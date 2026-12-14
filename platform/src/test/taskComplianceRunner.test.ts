import { beforeEach, describe, expect, it, vi } from 'vitest';

const enqueueUserNotificationMock = vi.hoisted(() => vi.fn());
const notifySuperAdminsMock = vi.hoisted(() => vi.fn());
const listReviewsMock = vi.hoisted(() => vi.fn());
const rolloutConfigMock = vi.hoisted(() => vi.fn());
const computeRiskMock = vi.hoisted(() => vi.fn());
const identityCheckMock = vi.hoisted(() => vi.fn());
const fromMock = vi.hoisted(() => vi.fn());
const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@/services/api/communications', () => ({
  enqueueUserNotification: enqueueUserNotificationMock,
  notifySuperAdmins: notifySuperAdminsMock,
}));

vi.mock('@/services/api/taskCompliance', () => ({
  listWithdrawalComplianceReviews: listReviewsMock,
}));

vi.mock('@/services/api/complianceRollout', () => ({
  getTaskComplianceRolloutConfig: rolloutConfigMock,
}));

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    from: fromMock,
    rpc: rpcMock,
  },
}));

vi.mock('@/services/api/complianceEnforcement', async () => {
  const actual = await vi.importActual<typeof import('@/services/api/complianceEnforcement')>('@/services/api/complianceEnforcement');

  return {
    ...actual,
    computeAndPersistComplianceRiskScore: computeRiskMock,
    runIdentityConsistencyCheck: identityCheckMock,
  };
});

import { handler } from '@/server/taskComplianceRunner';

type InsertCall = { table: string; payload: Record<string, unknown> };

const insertCalls: InsertCall[] = [];

describe('task compliance runner enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insertCalls.length = 0;

    listReviewsMock.mockResolvedValue([
      { userId: 'user-critical' },
      { userId: 'user-critical' },
      { userId: 'user-low' },
    ]);
    rolloutConfigMock.mockResolvedValue({ mode: 'full_enforce' });
    computeRiskMock.mockImplementation(async (userId: string) =>
      userId === 'user-critical' ? { score: 98, level: 'critical' } : { score: 30, level: 'low' });
    identityCheckMock.mockResolvedValue({ checkId: 'check-1', score: 10, status: 'passed' });
    enqueueUserNotificationMock.mockResolvedValue('notification-1');
    notifySuperAdminsMock.mockResolvedValue(1);
    rpcMock.mockResolvedValue({ data: null, error: null });

    fromMock.mockImplementation((table: string) => ({
      insert: (payload: Record<string, unknown>) => {
        insertCalls.push({ table, payload });

        return {
          select: () => ({
            single: async () => ({ data: { id: 'action-1' }, error: null }),
          }),
        };
      },
    }));
  });

  it('applies one hold and sends one user message per critical user', async () => {
    const response = await handler({ httpMethod: 'POST' });
    const body = JSON.parse(response.body) as { outputs: Array<{ userId: string; enforcement: unknown }> };

    expect(response.statusCode).toBe(200);
    expect(body.outputs).toHaveLength(2);
    expect(body.outputs.filter((output) => output.enforcement)).toHaveLength(1);

    const actions = insertCalls.filter((call) => call.table === 'compliance_enforcement_actions');
    expect(actions).toHaveLength(1);
    expect(actions[0].payload.action_type).toBe('hold');
    expect(actions[0].payload.user_id).toBe('user-critical');

    expect(enqueueUserNotificationMock).toHaveBeenCalledTimes(1);
    const [userId, payload] = enqueueUserNotificationMock.mock.calls[0] as [string, {
      title: string;
      message: string;
      type: string;
      templateKey: string;
    }];
    expect(userId).toBe('user-critical');
    expect(payload.title).toBe('Compliance enforcement applied: account hold');
    expect(payload.message).toContain('account hold');
    expect(payload.message).toContain('Reason:');
    expect(payload.type).toBe('warning');
    expect(payload.templateKey).toBe('compliance_enforcement_applied');

    expect(notifySuperAdminsMock).toHaveBeenCalledTimes(1);
  });

  it('does not enforce anyone when the rollout mode is not full enforcement', async () => {
    rolloutConfigMock.mockResolvedValue({ mode: 'shadow_enforce' });

    const response = await handler({ httpMethod: 'POST' });
    const body = JSON.parse(response.body) as { outputs: Array<{ enforcement: unknown }> };

    expect(response.statusCode).toBe(200);
    expect(body.outputs.every((output) => output.enforcement === null)).toBe(true);
    expect(insertCalls).toHaveLength(0);
    expect(enqueueUserNotificationMock).not.toHaveBeenCalled();
  });
});
