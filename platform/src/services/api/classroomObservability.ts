export const CLASSROOM_OBSERVABILITY_POLICY_KEY = 'classroom_observability_policy';
export const CLASSROOM_OBSERVABILITY_ALERT_STATE_KEY = 'classroom_observability_alert_state';

export interface ClassroomObservabilityPolicy {
  enabled: boolean;
  windowMinutes: number;
  reviewSessionThreshold: number;
  blockedSessionThreshold: number;
  heldRewardThreshold: number;
  blockedTutorThreshold: number;
  alertCooldownMinutes: number;
}

export interface ClassroomObservabilityMetrics {
  reviewSessions: number;
  blockedSessions: number;
  heldRewards: number;
  blockedTutorMessages: number;
}

export type ClassroomObservabilityAlertCode =
  | 'review_sessions'
  | 'blocked_sessions'
  | 'held_rewards'
  | 'blocked_tutor_messages';

export interface ClassroomObservabilityAlert {
  code: ClassroomObservabilityAlertCode;
  metric: keyof ClassroomObservabilityMetrics;
  value: number;
  threshold: number;
  message: string;
}

export interface ClassroomObservabilityAlertState {
  lastAlertAt?: string;
  lastAlertSignature?: string;
  lastAlertCodes?: string[];
  lastAlertCount?: number;
}

const DEFAULT_POLICY: ClassroomObservabilityPolicy = {
  enabled: true,
  windowMinutes: 60,
  reviewSessionThreshold: 5,
  blockedSessionThreshold: 3,
  heldRewardThreshold: 5,
  blockedTutorThreshold: 5,
  alertCooldownMinutes: 60,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function toBoolean(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true') return true;
    if (normalized === 'false') return false;
  }
  return fallback;
}

function toClampedInteger(value: unknown, fallback: number, min: number, max: number): number {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(parsed)) return fallback;
  return Math.round(Math.min(max, Math.max(min, parsed)));
}

function toCount(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed);
}

export function getDefaultClassroomObservabilityPolicy(): ClassroomObservabilityPolicy {
  return { ...DEFAULT_POLICY };
}

export function normalizeClassroomObservabilityPolicy(value: unknown): ClassroomObservabilityPolicy {
  if (!isRecord(value)) {
    return getDefaultClassroomObservabilityPolicy();
  }

  return {
    enabled: toBoolean(value.enabled, DEFAULT_POLICY.enabled),
    windowMinutes: toClampedInteger(value.windowMinutes, DEFAULT_POLICY.windowMinutes, 5, 1440),
    reviewSessionThreshold: toClampedInteger(
      value.reviewSessionThreshold,
      DEFAULT_POLICY.reviewSessionThreshold,
      1,
      1000,
    ),
    blockedSessionThreshold: toClampedInteger(
      value.blockedSessionThreshold,
      DEFAULT_POLICY.blockedSessionThreshold,
      1,
      1000,
    ),
    heldRewardThreshold: toClampedInteger(
      value.heldRewardThreshold,
      DEFAULT_POLICY.heldRewardThreshold,
      1,
      1000,
    ),
    blockedTutorThreshold: toClampedInteger(
      value.blockedTutorThreshold,
      DEFAULT_POLICY.blockedTutorThreshold,
      1,
      1000,
    ),
    alertCooldownMinutes: toClampedInteger(
      value.alertCooldownMinutes,
      DEFAULT_POLICY.alertCooldownMinutes,
      5,
      1440,
    ),
  };
}

export function normalizeClassroomObservabilityMetrics(value: unknown): ClassroomObservabilityMetrics {
  if (!isRecord(value)) {
    return { reviewSessions: 0, blockedSessions: 0, heldRewards: 0, blockedTutorMessages: 0 };
  }

  return {
    reviewSessions: toCount(value.reviewSessions),
    blockedSessions: toCount(value.blockedSessions),
    heldRewards: toCount(value.heldRewards),
    blockedTutorMessages: toCount(value.blockedTutorMessages),
  };
}

export function normalizeClassroomObservabilityAlertState(value: unknown): ClassroomObservabilityAlertState {
  if (!isRecord(value)) return {};

  const state: ClassroomObservabilityAlertState = {};
  if (typeof value.lastAlertAt === 'string' && value.lastAlertAt.trim()) {
    state.lastAlertAt = value.lastAlertAt.trim();
  }
  if (typeof value.lastAlertSignature === 'string' && value.lastAlertSignature.trim()) {
    state.lastAlertSignature = value.lastAlertSignature.trim();
  }
  if (Array.isArray(value.lastAlertCodes)) {
    state.lastAlertCodes = value.lastAlertCodes.filter((code): code is string => typeof code === 'string');
  }
  if (typeof value.lastAlertCount === 'number' && Number.isFinite(value.lastAlertCount)) {
    state.lastAlertCount = Math.max(0, Math.round(value.lastAlertCount));
  }
  return state;
}

export function evaluateClassroomObservabilityAlerts(
  metrics: ClassroomObservabilityMetrics,
  policy: ClassroomObservabilityPolicy,
): ClassroomObservabilityAlert[] {
  const alerts: ClassroomObservabilityAlert[] = [];

  if (metrics.reviewSessions >= policy.reviewSessionThreshold) {
    alerts.push({
      code: 'review_sessions',
      metric: 'reviewSessions',
      value: metrics.reviewSessions,
      threshold: policy.reviewSessionThreshold,
      message: `Review-risk learning sessions ${metrics.reviewSessions} reached threshold ${policy.reviewSessionThreshold}.`,
    });
  }

  if (metrics.blockedSessions >= policy.blockedSessionThreshold) {
    alerts.push({
      code: 'blocked_sessions',
      metric: 'blockedSessions',
      value: metrics.blockedSessions,
      threshold: policy.blockedSessionThreshold,
      message: `Blocked learning sessions ${metrics.blockedSessions} reached threshold ${policy.blockedSessionThreshold}.`,
    });
  }

  if (metrics.heldRewards >= policy.heldRewardThreshold) {
    alerts.push({
      code: 'held_rewards',
      metric: 'heldRewards',
      value: metrics.heldRewards,
      threshold: policy.heldRewardThreshold,
      message: `Held learning rewards ${metrics.heldRewards} reached threshold ${policy.heldRewardThreshold}.`,
    });
  }

  if (metrics.blockedTutorMessages >= policy.blockedTutorThreshold) {
    alerts.push({
      code: 'blocked_tutor_messages',
      metric: 'blockedTutorMessages',
      value: metrics.blockedTutorMessages,
      threshold: policy.blockedTutorThreshold,
      message: `Blocked tutor messages ${metrics.blockedTutorMessages} reached threshold ${policy.blockedTutorThreshold}.`,
    });
  }

  return alerts;
}

export function buildClassroomObservabilityAlertSignature(
  alerts: ClassroomObservabilityAlert[],
): string {
  return alerts
    .map((alert) => alert.code)
    .sort()
    .join('|');
}

export function shouldSendClassroomObservabilityAlert(input: {
  alerts: ClassroomObservabilityAlert[];
  state: ClassroomObservabilityAlertState;
  cooldownMinutes: number;
  nowMs: number;
}): boolean {
  if (!input.alerts.length) return false;

  const signature = buildClassroomObservabilityAlertSignature(input.alerts);
  if (input.state.lastAlertSignature && input.state.lastAlertSignature !== signature) {
    return true;
  }

  if (!input.state.lastAlertAt) return true;
  const lastAlertMs = new Date(input.state.lastAlertAt).getTime();
  if (!Number.isFinite(lastAlertMs)) return true;

  return input.nowMs - lastAlertMs >= input.cooldownMinutes * 60 * 1000;
}
