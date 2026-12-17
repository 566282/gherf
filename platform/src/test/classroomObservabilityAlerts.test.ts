import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildClassroomObservabilityAlertSignature,
  evaluateClassroomObservabilityAlerts,
  getDefaultClassroomObservabilityPolicy,
  normalizeClassroomObservabilityAlertState,
  normalizeClassroomObservabilityPolicy,
  shouldSendClassroomObservabilityAlert,
} from '@/services/api/classroomObservability';

const createClientMock = vi.hoisted(() => vi.fn());

vi.mock('@supabase/supabase-js', () => ({
  createClient: createClientMock,
}));

import { handler } from '@/server/classroomObservabilityRunner';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const migration078 = readFileSync(path.join(migrationsDir, '078_classroom_observability_alerts.sql'), 'utf8');
const migration079 = readFileSync(path.join(migrationsDir, '079_classroom_observability_cron.sql'), 'utf8');

const originalEnv = { ...process.env };

function makeCountQuery(count: number) {
  const query = {
    eq: vi.fn(),
    gte: vi.fn().mockResolvedValue({ count, error: null }),
  };
  query.eq.mockReturnValue(query);
  return query;
}

function createAdminClient(options: {
  policy?: Record<string, unknown>;
  state?: Record<string, unknown>;
  counts?: { review?: number; blocked?: number; held?: number; tutor?: number };
  profileRole?: string | null;
  adminIds?: string[];
  userError?: boolean;
  insertError?: unknown;
  stateError?: unknown;
  settingsError?: unknown;
}) {
  const insertRows: Array<Record<string, unknown>> = [];
  const stateUpserts: Array<Record<string, unknown>> = [];

  const settingsRows = [
    { key: 'classroom_observability_policy', value: options.policy ?? null },
    { key: 'classroom_observability_alert_state', value: options.state ?? null },
  ];

  const settingsTable = {
    select: vi.fn(() => ({
      in: vi.fn().mockResolvedValue({
        data: options.settingsError ? null : settingsRows,
        error: options.settingsError ?? null,
      }),
    })),
    upsert: vi.fn((row: Record<string, unknown>) => {
      stateUpserts.push(row);
      return Promise.resolve({ error: options.stateError ?? null });
    }),
  };

  const learningSessionsQuery = makeCountQuery(options.counts?.review ?? 0);
  const learningSessionsTable = {
    select: vi.fn(() => learningSessionsQuery),
  };
  // Need different counts for blocked sessions. We'll make select return based on eq first arg.
  learningSessionsTable.select = vi.fn(() => {
    const query = {
      eq: vi.fn((_column: string, value: string) => {
        const next = {
          gte: vi.fn().mockResolvedValue({
            count: value === 'review' ? (options.counts?.review ?? 0) : (options.counts?.blocked ?? 0),
            error: null,
          }),
        };
        return next;
      }),
    };
    return query;
  });

  const rewardQuery = {
    eq: vi.fn(() => ({
      gte: vi.fn().mockResolvedValue({ count: options.counts?.held ?? 0, error: null }),
    })),
  };
  const rewardTable = { select: vi.fn(() => rewardQuery) };

  const tutorQuery = {
    eq: vi.fn(() => ({
      gte: vi.fn().mockResolvedValue({ count: options.counts?.tutor ?? 0, error: null }),
    })),
  };
  const tutorTable = { select: vi.fn(() => tutorQuery) };

  const notificationsTable = {
    insert: vi.fn((rows: Array<Record<string, unknown>>) => {
      insertRows.push(...rows);
      return Promise.resolve({ error: options.insertError ?? null });
    }),
  };

  const adminClient = {
    auth: {
      getUser: vi.fn().mockResolvedValue(
        options.userError
          ? { data: { user: null }, error: new Error('bad token') }
          : { data: { user: { id: 'user-1' } }, error: null },
      ),
    },
    from: vi.fn((table: string) => {
      if (table === 'platform_settings') return settingsTable;
      if (table === 'learning_sessions') return learningSessionsTable;
      if (table === 'learning_reward_events') return rewardTable;
      if (table === 'learning_tutor_messages') return tutorTable;
      if (table === 'profiles' && !options.adminIds) {
        // first profile lookup by id uses maybeSingle; list uses eq role. Distinguish by call count is hard; return combined.
      }
      if (table === 'profiles') {
        // Return an object supporting both maybeSingle and eq->resolved
        return {
          select: vi.fn(() => ({
            eq: vi.fn((column: string, _value: string) => {
              if (column === 'id') {
                return {
                  maybeSingle: vi.fn().mockResolvedValue({
                    data: options.profileRole ? { role: options.profileRole } : null,
                    error: null,
                  }),
                };
              }
              return Promise.resolve({
                data: (options.adminIds ?? ['admin-1']).map((id) => ({ id })),
                error: null,
              });
            }),
          })),
        };
      }
      if (table === 'user_notifications') return notificationsTable;
      throw new Error(`Unexpected table ${table}`);
    }),
  };

  return { adminClient, insertRows, stateUpserts, settingsTable };
}

describe('classroom observability policy', () => {
  it('normalizes defaults and clamps unsafe values', () => {
    expect(normalizeClassroomObservabilityPolicy(null)).toEqual(getDefaultClassroomObservabilityPolicy());

    const normalized = normalizeClassroomObservabilityPolicy({
      enabled: 'false',
      windowMinutes: 1,
      reviewSessionThreshold: 0,
      blockedSessionThreshold: 99999,
      heldRewardThreshold: 'bad',
      blockedTutorThreshold: 2,
      alertCooldownMinutes: 1,
    });

    expect(normalized).toMatchObject({
      enabled: false,
      windowMinutes: 5,
      reviewSessionThreshold: 1,
      blockedSessionThreshold: 1000,
      heldRewardThreshold: 5,
      blockedTutorThreshold: 2,
      alertCooldownMinutes: 5,
    });
  });

  it('normalizes alert state', () => {
    expect(normalizeClassroomObservabilityAlertState('bad')).toEqual({});
    expect(
      normalizeClassroomObservabilityAlertState({
        lastAlertAt: ' 2026-12-17T10:00:00.000Z ',
        lastAlertSignature: 'a|b',
        lastAlertCodes: ['x', 1],
        lastAlertCount: 2.4,
      }),
    ).toEqual({
      lastAlertAt: '2026-12-17T10:00:00.000Z',
      lastAlertSignature: 'a|b',
      lastAlertCodes: ['x'],
      lastAlertCount: 2,
    });
  });

  it('evaluates thresholds', () => {
    const alerts = evaluateClassroomObservabilityAlerts(
      { reviewSessions: 5, blockedSessions: 1, heldRewards: 5, blockedTutorMessages: 0 },
      { ...getDefaultClassroomObservabilityPolicy(), blockedSessionThreshold: 3, blockedTutorThreshold: 5 },
    );
    expect(alerts.map((alert) => alert.code)).toEqual(['review_sessions', 'held_rewards']);
  });

  it('seeds migration 078', () => {
    expect(migration078).toContain("'classroom_observability_policy'");
    expect(migration078).toContain('"reviewSessionThreshold":5');
    expect(migration078).toContain("'classroom_ops_alert'");
    expect(migration078).toContain("ON CONFLICT (key) DO NOTHING");
  });

  it('schedules migration 079', () => {
    expect(migration079).toContain('cron.schedule(');
    expect(migration079).toContain("'classroom-observability-runner'");
    expect(migration079).toContain("*/20 * * * *");
    expect(migration079).toContain('classroom_observability_service_role_key');
    expect(migration079).toContain('classroom_observability_runner_url');
    expect(migration079).toContain('Missing Vault secret classroom_observability_runner_url');
    expect(migration079).not.toContain('https://www.go4wealth.org');
  });

  it('builds signatures and cooldown decisions', () => {
    const alerts = evaluateClassroomObservabilityAlerts(
      { reviewSessions: 5, blockedSessions: 0, heldRewards: 0, blockedTutorMessages: 0 },
      getDefaultClassroomObservabilityPolicy(),
    );
    const signature = buildClassroomObservabilityAlertSignature(alerts);
    expect(signature).toBe('review_sessions');

    const now = Date.parse('2026-12-17T11:00:00.000Z');
    expect(
      shouldSendClassroomObservabilityAlert({
        alerts,
        state: { lastAlertAt: '2026-12-17T10:30:00.000Z', lastAlertSignature: signature },
        cooldownMinutes: 60,
        nowMs: now,
      }),
    ).toBe(false);
    expect(
      shouldSendClassroomObservabilityAlert({
        alerts,
        state: { lastAlertAt: '2026-12-17T09:00:00.000Z', lastAlertSignature: signature },
        cooldownMinutes: 60,
        nowMs: now,
      }),
    ).toBe(true);
    expect(
      shouldSendClassroomObservabilityAlert({
        alerts,
        state: { lastAlertAt: '2026-12-17T10:59:00.000Z', lastAlertSignature: 'held_rewards' },
        cooldownMinutes: 60,
        nowMs: now,
      }),
    ).toBe(true);
  });
});

describe('classroom observability runner', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
    process.env.NODE_ENV = 'test';
    process.env.SUPABASE_URL = 'https://example.supabase.co';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'service-role-key';
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('requires authentication', async () => {
    const { adminClient } = createAdminClient({});
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({ httpMethod: 'POST', headers: {}, body: null });
    expect(response.statusCode).toBe(401);
  });

  it('requires super admin for user tokens', async () => {
    const { adminClient } = createAdminClient({ profileRole: 'learner' });
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer user-token' },
      body: null,
    });
    expect(response.statusCode).toBe(403);
  });

  it('returns disabled result when policy disabled', async () => {
    const { adminClient } = createAdminClient({
      policy: { enabled: false, windowMinutes: 60, reviewSessionThreshold: 5, blockedSessionThreshold: 3, heldRewardThreshold: 5, blockedTutorThreshold: 5, alertCooldownMinutes: 60 },
    });
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer service-role-key' },
      body: null,
    });
    const body = JSON.parse(response.body ?? '{}');
    expect(response.statusCode).toBe(200);
    expect(body.enabled).toBe(false);
    expect(body.alertSent).toBe(false);
  });

  it('sends alerts and updates cooldown state', async () => {
    const { adminClient, insertRows, stateUpserts } = createAdminClient({
      policy: { enabled: true, windowMinutes: 60, reviewSessionThreshold: 1, blockedSessionThreshold: 10, heldRewardThreshold: 10, blockedTutorThreshold: 10, alertCooldownMinutes: 60 },
      counts: { review: 2, blocked: 0, held: 0, tutor: 0 },
      adminIds: ['admin-1', 'admin-2'],
    });
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer service-role-key' },
      body: null,
    });
    const body = JSON.parse(response.body ?? '{}');
    expect(response.statusCode).toBe(200);
    expect(body.alertSent).toBe(true);
    expect(body.notifiedAdmins).toBe(2);
    expect(insertRows).toHaveLength(2);
    expect(stateUpserts).toHaveLength(1);
    expect(stateUpserts[0].key).toBe('classroom_observability_alert_state');
  });

  it('does not send when no thresholds are met', async () => {
    const { adminClient, insertRows, stateUpserts } = createAdminClient({
      policy: { enabled: true, windowMinutes: 60, reviewSessionThreshold: 10, blockedSessionThreshold: 10, heldRewardThreshold: 10, blockedTutorThreshold: 10, alertCooldownMinutes: 60 },
      counts: { review: 1, blocked: 1, held: 1, tutor: 1 },
    });
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer service-role-key' },
      body: null,
    });
    const body = JSON.parse(response.body ?? '{}');
    expect(response.statusCode).toBe(200);
    expect(body.alerts).toEqual([]);
    expect(body.alertSent).toBe(false);
    expect(insertRows).toHaveLength(0);
    expect(stateUpserts).toHaveLength(0);
  });

  it('skips duplicate alerts during cooldown', async () => {
    const { adminClient, insertRows, stateUpserts } = createAdminClient({
      policy: { enabled: true, windowMinutes: 60, reviewSessionThreshold: 1, blockedSessionThreshold: 10, heldRewardThreshold: 10, blockedTutorThreshold: 10, alertCooldownMinutes: 60 },
      counts: { review: 2, blocked: 0, held: 0, tutor: 0 },
      state: {
        lastAlertAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
        lastAlertSignature: 'review_sessions',
      },
    });
    createClientMock.mockReturnValue(adminClient);

    const response = await handler({
      httpMethod: 'POST',
      headers: { authorization: 'Bearer service-role-key' },
      body: null,
    });
    const body = JSON.parse(response.body ?? '{}');
    expect(response.statusCode).toBe(200);
    expect(body.cooldownSkipped).toBe(true);
    expect(body.alertSent).toBe(false);
    expect(insertRows).toHaveLength(0);
    expect(stateUpserts).toHaveLength(0);
  });
});
