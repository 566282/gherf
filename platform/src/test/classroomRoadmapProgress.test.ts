import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/services/supabase/client', () => ({
  supabase: {},
}));

import { resolveRoadmapStepStatus } from '@/services/api/classroom';

const migrationsDir = path.resolve(__dirname, '../../supabase/migrations');
const migration072 = readFileSync(path.join(migrationsDir, '072_notification_delivery_receipts_and_dead_letter.sql'), 'utf8');
const migration073 = readFileSync(path.join(migrationsDir, '073_classroom_skill_tree_and_career_roadmaps.sql'), 'utf8');

describe('resolveRoadmapStepStatus', () => {
  const enrollments = [
    { courseId: 'course-complete', status: 'completed', progressPercent: 100 },
    { courseId: 'course-active', status: 'in_progress', progressPercent: 40 },
    { courseId: 'course-dropped', status: 'dropped', progressPercent: 10 },
  ];

  it('returns not_started when a step has no linked course or enrollment', () => {
    expect(resolveRoadmapStepStatus(undefined, enrollments)).toBe('not_started');
    expect(resolveRoadmapStepStatus('course-missing', enrollments)).toBe('not_started');
  });

  it('returns completed for completed courses or full progress', () => {
    expect(resolveRoadmapStepStatus('course-complete', enrollments)).toBe('completed');
    expect(
      resolveRoadmapStepStatus('course-progress-full', [
        { courseId: 'course-progress-full', status: 'in_progress', progressPercent: 100 },
      ]),
    ).toBe('completed');
  });

  it('returns in_progress for active enrollments and not_started for dropped ones', () => {
    expect(resolveRoadmapStepStatus('course-active', enrollments)).toBe('in_progress');
    expect(resolveRoadmapStepStatus('course-dropped', enrollments)).toBe('not_started');
  });
});

describe('notification delivery hardening migration (072)', () => {
  it('adds dead-letter and retry scheduling columns to the notification queue', () => {
    expect(migration072).toContain('ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ');
    expect(migration072).toContain('ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ');
    expect(migration072).toContain('ADD COLUMN IF NOT EXISTS last_delivery_status TEXT');
  });

  it('creates delivery receipts and per-channel retry policy tables with RLS', () => {
    expect(migration072).toContain('CREATE TABLE IF NOT EXISTS notification_delivery_receipts');
    expect(migration072).toContain("receipt_type IN ('sent', 'delivered', 'bounced', 'failed', 'opened', 'clicked')");
    expect(migration072).toContain('provider_event_id TEXT UNIQUE');
    expect(migration072).toContain('CREATE TABLE IF NOT EXISTS notification_channel_retry_policies');
    expect(migration072).toContain('ALTER TABLE notification_delivery_receipts ENABLE ROW LEVEL SECURITY');
    expect(migration072).toContain('ALTER TABLE notification_channel_retry_policies ENABLE ROW LEVEL SECURITY');
    expect(migration072).toContain('notification_delivery_receipts_select_own_or_admin');
    expect(migration072).toContain('notification_channel_retry_policies_manage_admin');
  });

  it('defines exponential backoff, dead-letter transitions, requeue, and receipt ingestion RPCs', () => {
    expect(migration072).toContain('CREATE OR REPLACE FUNCTION public.notification_retry_delay_seconds');
    expect(migration072).toContain('POWER(backoff_multiplier');
    expect(migration072).toContain('next_attempt_at <= CURRENT_TIMESTAMP');
    expect(migration072).toContain("next_status := 'failed'");
    expect(migration072).toContain("next_status := 'retry'");
    expect(migration072).toContain('max_retries = max_retry_attempts');
    expect(migration072).toContain('dead_lettered_at = CASE WHEN next_status = \'failed\'');
    expect(migration072).toContain('CREATE OR REPLACE FUNCTION public.requeue_notification_dead_letter');
    expect(migration072).toContain('CREATE OR REPLACE FUNCTION public.record_notification_delivery_receipt');
    expect(migration072).toContain('ON CONFLICT (provider_event_id) DO NOTHING');
  });
});

describe('classroom skill tree and career roadmap migration (073)', () => {
  it('creates skill path, skill node, roadmap, and roadmap step tables with RLS', () => {
    expect(migration073).toContain('CREATE TABLE IF NOT EXISTS learning_skill_paths');
    expect(migration073).toContain('CREATE TABLE IF NOT EXISTS learning_skill_nodes');
    expect(migration073).toContain('CREATE TABLE IF NOT EXISTS learning_career_roadmaps');
    expect(migration073).toContain('CREATE TABLE IF NOT EXISTS learning_career_roadmap_steps');
    expect(migration073).toContain('UNIQUE (path_id, slug)');
    expect(migration073).toContain('UNIQUE (roadmap_id, step_order)');
    expect(migration073).toContain('ALTER TABLE learning_skill_paths ENABLE ROW LEVEL SECURITY');
    expect(migration073).toContain('learning_skill_nodes_read_authenticated');
    expect(migration073).toContain('learning_career_roadmaps_manage_admin');
    expect(migration073).toContain('learning_career_roadmap_steps_read_authenticated');
  });

  it('seeds skill paths, linked roadmap steps, and role roadmap templates', () => {
    expect(migration073).toContain("'programming-foundations'");
    expect(migration073).toContain("'data-analytics-foundations'");
    expect(migration073).toContain("'data-analyst'");
    expect(migration073).toContain("'software-engineer'");
    expect(migration073).toContain("'ai-engineer'");
    expect(migration073).toContain("metadata ->> 'seedKey' = 'wmcs_ai_genai_course'");
    expect(migration073).toContain('prerequisite_node_id');
  });
});
