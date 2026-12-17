import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CLASSROOM_OBSERVABILITY_ALERT_STATE_KEY,
  CLASSROOM_OBSERVABILITY_POLICY_KEY,
  buildClassroomObservabilityAlertSignature,
  evaluateClassroomObservabilityAlerts,
  normalizeClassroomObservabilityAlertState,
  normalizeClassroomObservabilityPolicy,
  shouldSendClassroomObservabilityAlert,
  type ClassroomObservabilityAlert,
} from '../services/api/classroomObservability';
import { createErrorResponse, createJsonResponse } from './httpResponses';

const moduleName = 'classroom_observability_runner';
const realtimeTransport = WebSocket as unknown as typeof globalThis.WebSocket;
const superAdminRole = 'super_admin';
const notificationTemplateKey = 'classroom_ops_alert';
const alertRunbookPath = 'platform/docs/PHASE_19_CLASSROOM_LEARN_TO_EARN.md';

let cachedLocalEnv: Record<string, string> | null = null;

function parseEnvFile(content: string): Record<string, string> {
  const result: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const separatorIndex = line.indexOf('=');
    if (separatorIndex <= 0) continue;

    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }

  return result;
}

function readLocalEnvFile(): Record<string, string> {
  if (cachedLocalEnv) return cachedLocalEnv;

  const loaded: Record<string, string> = {};
  for (const candidate of [path.resolve(process.cwd(), '.env.local'), path.resolve(process.cwd(), '.env')]) {
    if (!existsSync(candidate)) continue;
    Object.assign(loaded, parseEnvFile(readFileSync(candidate, 'utf8')));
  }

  cachedLocalEnv = loaded;
  return loaded;
}

function resolveServerEnv(...keys: string[]): string {
  for (const key of keys) {
    const value = process.env[key];
    if (value && value.trim().length > 0) return value.trim();
  }

  if (process.env.NODE_ENV !== 'production') {
    const localEnv = readLocalEnvFile();
    for (const key of keys) {
      const value = localEnv[key];
      if (value && value.trim().length > 0) return value.trim();
    }
  }

  return '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function fail(statusCode: number, code: string, message: string, extraHeaders?: Record<string, string>) {
  return createErrorResponse({
    statusCode,
    module: moduleName,
    code,
    message,
    extraHeaders,
  });
}

function toCount(value: unknown): number {
  const count = Number(value);
  if (!Number.isFinite(count) || count < 0) return 0;
  return Math.round(count);
}

async function getSettings(adminClient: any): Promise<Record<string, unknown>> {
  const result = await adminClient
    .from('platform_settings')
    .select('key,value')
    .in('key', [CLASSROOM_OBSERVABILITY_POLICY_KEY, CLASSROOM_OBSERVABILITY_ALERT_STATE_KEY]);

  if (result.error) throw result.error;

  const map: Record<string, unknown> = {};
  for (const row of Array.isArray(result.data) ? result.data : []) {
    if (isRecord(row) && typeof row.key === 'string') {
      map[row.key] = row.value;
    }
  }
  return map;
}

async function countByStatus(adminClient: any, table: string, status: string, windowStart: string): Promise<number> {
  const result = await adminClient
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq('risk_status', status)
    .gte('created_at', windowStart);

  if (result.error) throw result.error;
  return toCount(result.count);
}

async function countByRowStatus(adminClient: any, table: string, column: string, value: string, windowStart: string): Promise<number> {
  const result = await adminClient
    .from(table)
    .select('id', { count: 'exact', head: true })
    .eq(column, value)
    .gte('created_at', windowStart);

  if (result.error) throw result.error;
  return toCount(result.count);
}

export type ClassroomObservabilityRunnerEvent = {
  httpMethod?: string;
  headers: Record<string, string | undefined>;
  body?: string | null;
};

export async function handler(event: ClassroomObservabilityRunnerEvent) {
  if ((event.httpMethod ?? 'POST') !== 'POST') {
    return fail(405, 'CLASSROOM_OBSERVABILITY_METHOD_NOT_ALLOWED', 'Method not allowed.');
  }

  const supabaseUrl = resolveServerEnv('SUPABASE_URL', 'VITE_SUPABASE_URL');
  const serviceRoleKey = resolveServerEnv('SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_SERVICE_ROLE');

  if (!supabaseUrl || !serviceRoleKey) {
    return fail(
      500,
      'CLASSROOM_OBSERVABILITY_CONFIG_MISSING',
      'Observability runner is not configured. Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.',
    );
  }

  const authorization = event.headers.authorization ?? event.headers.Authorization ?? '';
  const accessToken = authorization.startsWith('Bearer ') ? authorization.slice('Bearer '.length).trim() : '';

  if (!accessToken) {
    return fail(401, 'CLASSROOM_OBSERVABILITY_UNAUTHENTICATED', 'Missing authorization token.');
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
    realtime: {
      transport: realtimeTransport,
    },
  });

  const isServiceRoleCaller = accessToken === serviceRoleKey;

  if (!isServiceRoleCaller) {
    const { data: authData, error: authError } = await adminClient.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return fail(401, 'CLASSROOM_OBSERVABILITY_UNAUTHORIZED', 'Unauthorized.');
    }

    const { data: profile, error: profileError } = await adminClient
      .from('profiles')
      .select('role')
      .eq('id', authData.user.id)
      .maybeSingle<{ role: string }>();

    if (profileError || profile?.role !== superAdminRole) {
      return fail(403, 'CLASSROOM_OBSERVABILITY_FORBIDDEN', 'Only super admins can run classroom observability checks.');
    }
  }

  try {
    const settings = await getSettings(adminClient);
    const policy = normalizeClassroomObservabilityPolicy(settings[CLASSROOM_OBSERVABILITY_POLICY_KEY]);
    const state = normalizeClassroomObservabilityAlertState(settings[CLASSROOM_OBSERVABILITY_ALERT_STATE_KEY]);

    if (!policy.enabled) {
      return createJsonResponse(200, {
        ok: true,
        enabled: false,
        policy,
        metrics: null,
        alerts: [],
        alertSent: false,
        cooldownSkipped: false,
        notifiedAdmins: 0,
        message: 'Classroom observability alerts are disabled by policy.',
      });
    }

    const now = new Date();
    const nowMs = now.getTime();
    const windowStart = new Date(nowMs - policy.windowMinutes * 60 * 1000).toISOString();

    const [reviewSessions, blockedSessions, heldRewards, blockedTutorMessages] = await Promise.all([
      countByStatus(adminClient, 'learning_sessions', 'review', windowStart),
      countByStatus(adminClient, 'learning_sessions', 'blocked', windowStart),
      countByRowStatus(adminClient, 'learning_reward_events', 'status', 'held', windowStart),
      countByRowStatus(adminClient, 'learning_tutor_messages', 'status', 'blocked', windowStart),
    ]);

    const metrics = {
      reviewSessions,
      blockedSessions,
      heldRewards,
      blockedTutorMessages,
    };

    const alerts = evaluateClassroomObservabilityAlerts(metrics, policy);
    const alertSignature = buildClassroomObservabilityAlertSignature(alerts);
    const sendAlert = shouldSendClassroomObservabilityAlert({
      alerts,
      state,
      cooldownMinutes: policy.alertCooldownMinutes,
      nowMs,
    });

    let alertSent = false;
    let cooldownSkipped = false;
    let notifiedAdmins = 0;

    if (!alerts.length) {
      return createJsonResponse(200, {
        ok: true,
        enabled: true,
        policy,
        metrics,
        alerts: [],
        alertSent: false,
        cooldownSkipped: false,
        notifiedAdmins: 0,
      });
    }

    if (!sendAlert) {
      cooldownSkipped = true;
    } else {
      const { data: admins, error: adminError } = await adminClient
        .from('profiles')
        .select('id')
        .eq('role', superAdminRole);

      if (adminError) {
        return fail(500, 'CLASSROOM_OBSERVABILITY_ADMIN_LOAD_FAILED', 'Unable to load classroom alert recipients.');
      }

      const adminIds = Array.isArray(admins)
        ? admins.map((row: { id?: unknown }) => String(row.id ?? '')).filter(Boolean)
        : [];

      if (!adminIds.length) {
        return createJsonResponse(200, {
          ok: true,
          enabled: true,
          policy,
          metrics,
          alerts,
          alertSent: false,
          cooldownSkipped: false,
          notifiedAdmins: 0,
          message: 'No super admin recipients are configured.',
        });
      }

      const nowIso = now.toISOString();
      const notificationRows = adminIds.map((userId) => ({
        user_id: userId,
        title: 'Classroom operations alert',
        message: alerts.map((alert: ClassroomObservabilityAlert) => alert.message).join(' '),
        type: 'warning',
        channel: 'in_app',
        category: 'classroom',
        template_key: notificationTemplateKey,
        is_promotional: false,
        metadata: {
          source: 'classroom_observability_runner',
          windowMinutes: policy.windowMinutes,
          runbookPath: alertRunbookPath,
          alerts,
          metrics,
          windowStart,
        },
      }));

      const insertResult = await adminClient.from('user_notifications').insert(notificationRows);
      if (insertResult.error) {
        return fail(500, 'CLASSROOM_OBSERVABILITY_ALERT_INSERT_FAILED', 'Unable to send classroom observability alerts.');
      }

      const stateWrite = await adminClient.from('platform_settings').upsert(
        {
          key: CLASSROOM_OBSERVABILITY_ALERT_STATE_KEY,
          value: {
            lastAlertAt: nowIso,
            lastAlertSignature: alertSignature,
            lastAlertCodes: alerts.map((alert) => alert.code),
            lastAlertCount: alerts.length,
          },
          description: 'Last classroom observability alert sent by the runner.',
        },
        { onConflict: 'key' },
      );

      if (stateWrite.error) {
        return fail(500, 'CLASSROOM_OBSERVABILITY_STATE_SAVE_FAILED', 'Unable to save classroom alert cooldown state.');
      }

      alertSent = true;
      notifiedAdmins = adminIds.length;
    }

    return createJsonResponse(200, {
      ok: true,
      enabled: true,
      policy,
      metrics,
      alerts,
      alertSent,
      cooldownSkipped,
      notifiedAdmins,
    });
  } catch (error) {
    return fail(500, 'CLASSROOM_OBSERVABILITY_RUN_FAILED', error instanceof Error ? error.message : 'Unable to run classroom observability checks.');
  }
}
