import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assertClassroomTelemetryPayloadSize,
  CLASSROOM_TELEMETRY_MAX_STRING_LENGTH,
  isSensitiveTelemetryKey,
  sanitizeClassroomTelemetryPayload,
  sanitizeClassroomTelemetrySource,
  sanitizeTelemetryText,
} from '@/services/api/classroomPrivacy';

const supabaseState = vi.hoisted(() => ({
  from: vi.fn(),
}));

const contractState = vi.hoisted(() => ({
  getClassroomRolloutSettings: vi.fn(),
  validateLearningEventEnvelope: vi.fn(),
}));

vi.mock('@/services/supabase/client', () => ({
  supabase: {
    from: supabaseState.from,
  },
}));

vi.mock('@/services/api/classroomContracts', () => ({
  getClassroomRolloutSettings: contractState.getClassroomRolloutSettings,
  validateLearningEventEnvelope: contractState.validateLearningEventEnvelope,
}));

import { appendLearningEvent, startLearningSession } from '@/services/api/classroom';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const migration076 = readFileSync(
  path.join(migrationsDir, '076_classroom_telemetry_privacy_and_rate_limits.sql'),
  'utf8',
);

describe('classroom telemetry privacy helpers', () => {
  it('detects sensitive keys across common naming styles', () => {
    expect(isSensitiveTelemetryKey('contactEmail')).toBe(true);
    expect(isSensitiveTelemetryKey('phone_number')).toBe(true);
    expect(isSensitiveTelemetryKey('access_token')).toBe(true);
    expect(isSensitiveTelemetryKey('csrfTokenValue')).toBe(true);
    expect(isSensitiveTelemetryKey('ip_address')).toBe(true);
    expect(isSensitiveTelemetryKey('user_id')).toBe(true);
    expect(isSensitiveTelemetryKey('watchSeconds')).toBe(false);
    expect(isSensitiveTelemetryKey('completionPercent')).toBe(false);
  });

  it('masks email addresses and phone numbers in free text', () => {
    expect(sanitizeTelemetryText('Mail learner@example.com or call 555-123-4567.')).toBe(
      'Mail [redacted-email] or call [redacted-phone].',
    );
    
    const longText = 'a'.repeat(CLASSROOM_TELEMETRY_MAX_STRING_LENGTH + 20);
    expect(sanitizeTelemetryText(longText)).toHaveLength(CLASSROOM_TELEMETRY_MAX_STRING_LENGTH);
  });

  it('redacts PII keys recursively while preserving safe telemetry fields', () => {
    const sanitized = sanitizeClassroomTelemetryPayload({
      route: 'learning_session_page',
      watchSeconds: 42,
      email: 'learner@example.com',
      nested: {
        parentPhone: '555-123-4567',
        note: 'Contact me at learner@example.com',
        completionPercent: 80,
      },
      items: [{ accessToken: 'secret-token' }, { label: 'safe' }],
    });

    expect(sanitized).toEqual({
      route: 'learning_session_page',
      watchSeconds: 42,
      email: '[redacted]',
      nested: {
        parentPhone: '[redacted]',
        note: 'Contact me at [redacted-email]',
        completionPercent: 80,
      },
      items: [{ accessToken: '[redacted]' }, { label: 'safe' }],
    });
  });

  it('redacts PII in object keys and drops empty normalized keys', () => {
    const sanitized = sanitizeClassroomTelemetryPayload({
      'learner@example.com': 'note',
      '555-123-4567': 'call',
      '!!!': 'drop',
      csrfTokenValue: 'secret',
    });

    expect(sanitized).toEqual({
      '[redacted-email]': 'note',
      '[redacted-phone]': 'call',
      csrfTokenValue: '[redacted]',
    });
    expect(sanitizeClassroomTelemetryPayload(sanitized)).toEqual(sanitized);
  });

  it('sanitizes telemetry source labels and enforces payload size limits', () => {
    expect(sanitizeClassroomTelemetrySource('learner@example.com')).toBe('redacted-email');
    expect(sanitizeClassroomTelemetrySource('web_classroom_session_page')).toBe('web_classroom_session_page');
    expect(sanitizeClassroomTelemetrySource('   ')).toBe('web');
    expect(() => assertClassroomTelemetryPayloadSize({ value: 'x'.repeat(200) }, 64)).toThrow(
      'Classroom telemetry payload is too large. Maximum size is 64 bytes.',
    );
    expect(() => assertClassroomTelemetryPayloadSize({ route: 'lesson' }, 64)).not.toThrow();
  });
});

describe('classroom telemetry service privacy wiring', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    contractState.getClassroomRolloutSettings.mockResolvedValue({
      enabled: true,
      cohort: 'internal',
      allowLearnerRoutes: true,
      allowAdminRoutes: true,
      allowRewardPayouts: true,
      allowWalletTransfers: true,
      allowTutor: true,
      eventSchemaVersion: 'classroom_learning_event_v1',
      apiSchemaVersion: 'classroom_learning_api_v1',
    });
  });

  it('redacts session metadata before inserting a learning session', async () => {
    const single = vi.fn().mockResolvedValue({
      data: { id: 'session-1', metadata: {} },
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const insert = vi.fn().mockReturnValue({ select });
    supabaseState.from.mockReturnValue({ insert });

    await startLearningSession({
      userId: 'user-1',
      courseId: 'course-1',
      lessonId: 'lesson-1',
      source: 'learner@example.com',
      metadata: {
        contactEmail: 'learner@example.com',
        route: 'learning_session_page',
        nested: { phone: '555-123-4567', watchSeconds: 30 },
      },
    });

    expect(supabaseState.from).toHaveBeenCalledWith('learning_sessions');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        metadata: {
          contactEmail: '[redacted]',
          route: 'learning_session_page',
          nested: { phone: '[redacted]', watchSeconds: 30 },
          source: 'redacted-email',
        },
      }),
    );
  });

  it('redacts event payloads and source before inserting a learning event', async () => {
    const insert = vi.fn().mockResolvedValue({ error: null });
    supabaseState.from.mockReturnValue({ insert });

    await appendLearningEvent({
      userId: 'user-1',
      sessionId: 'session-1',
      courseId: 'course-1',
      lessonId: 'lesson-1',
      event: {
        schemaVersion: 'classroom_learning_event_v1',
        eventType: 'session_heartbeat',
        eventTime: '2026-12-17T10:00:00.000Z',
        source: 'web',
        payload: {
          route: 'learning_session_page',
          watchSeconds: 30,
          email: 'learner@example.com',
          note: 'Call 555-123-4567',
          nested: { phone_number: '555-123-4567', completionPercent: 75 },
        },
      },
    });

    expect(contractState.validateLearningEventEnvelope).toHaveBeenCalledTimes(1);
    expect(supabaseState.from).toHaveBeenCalledWith('learning_events');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        source: 'web',
        payload: {
          schemaVersion: 'classroom_learning_event_v1',
          route: 'learning_session_page',
          watchSeconds: 30,
          email: '[redacted]',
          note: 'Call [redacted-phone]',
          nested: { phone_number: '[redacted]', completionPercent: 75 },
        },
      }),
    );
  });
});

describe('classroom telemetry privacy and rate-limit migration (076)', () => {
  it('seeds configurable telemetry rate limits and payload size policy', () => {
    expect(migration076).toContain("'classroom_telemetry_policy'");
    expect(migration076).toContain('"sessionStartLimit":10');
    expect(migration076).toContain('"sessionStartWindowSeconds":300');
    expect(migration076).toContain('"eventLimit":120');
    expect(migration076).toContain('"eventWindowSeconds":60');
    expect(migration076).toContain('"maxPayloadBytes":16384');
    expect(migration076).toContain('ON CONFLICT (key) DO NOTHING');
  });

  it('defines recursive PII redaction and backfill for existing session and event rows', () => {
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_text');
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_source');
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_payload');
    expect(migration076).toContain('[[:cntrl:]]');
    expect(migration076).toContain("'[redacted]'::text");
    expect(migration076).toContain("'[redacted-email]'");
    expect(migration076).toContain("'[redacted-phone]'");
    expect(migration076).toContain('UPDATE public.learning_sessions');
    expect(migration076).toContain('UPDATE public.learning_events');
    expect(migration076).toContain('metadata IS DISTINCT FROM public.learning_sanitize_telemetry_payload');
    expect(migration076).toContain('payload IS DISTINCT FROM public.learning_sanitize_telemetry_payload');
    expect(migration076).toContain('SET source = public.learning_sanitize_telemetry_source(source)');
    expect(migration076).toContain('WHERE source IS DISTINCT FROM public.learning_sanitize_telemetry_source(source)');
  });

  it('enforces rate limits and redaction in triggers on both telemetry tables', () => {
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_check_telemetry_rate_limit');
    expect(migration076).toContain('RETURNS TABLE(allowed BOOLEAN, retry_after_seconds INTEGER)');
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_enforce_session_telemetry()');
    expect(migration076).toContain('CREATE OR REPLACE FUNCTION public.learning_enforce_event_telemetry()');
    expect(migration076).toContain("'classroom_telemetry_session_start'");
    expect(migration076).toContain("'classroom_telemetry_event'");
    expect(migration076).toContain('CREATE TRIGGER learning_sessions_pii_rate_limit');
    expect(migration076).toContain('CREATE TRIGGER learning_events_pii_rate_limit');
    expect(migration076).toContain('BEFORE INSERT OR UPDATE ON public.learning_sessions');
    expect(migration076).toContain('BEFORE INSERT OR UPDATE ON public.learning_events');
    expect(migration076).toContain('Classroom session start rate limit exceeded');
    expect(migration076).toContain('Classroom telemetry event rate limit exceeded');
  });

  it('keeps helper and trigger functions internal', () => {
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_text(TEXT) FROM PUBLIC');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_source(TEXT) FROM PUBLIC');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_payload(JSONB, INTEGER) FROM PUBLIC');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_payload(JSONB, INTEGER) FROM anon, authenticated, service_role');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_check_telemetry_rate_limit(TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_check_telemetry_rate_limit(TEXT, TEXT, INTEGER, INTEGER) FROM anon, authenticated, service_role');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_enforce_session_telemetry() FROM anon, authenticated, service_role');
    expect(migration076).toContain('REVOKE ALL ON FUNCTION public.learning_enforce_event_telemetry() FROM anon, authenticated, service_role');
  });
});
