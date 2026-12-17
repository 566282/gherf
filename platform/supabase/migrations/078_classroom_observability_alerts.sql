-- 078_classroom_observability_alerts.sql
-- Phase 19 readiness: configurable classroom alert thresholds and admin alert template.

INSERT INTO platform_settings (key, value, description)
VALUES (
  'classroom_observability_policy',
  '{"enabled":true,"windowMinutes":60,"reviewSessionThreshold":5,"blockedSessionThreshold":3,"heldRewardThreshold":5,"blockedTutorThreshold":5,"alertCooldownMinutes":60}'::jsonb,
  'Classroom observability alert thresholds, monitoring window, and cooldown controls.'
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO communication_templates (
  key,
  name,
  description,
  channels,
  subject,
  body,
  push_title,
  push_body,
  sms_body,
  is_enabled,
  metadata
)
VALUES (
  'classroom_ops_alert',
  'Classroom operations alert',
  'Admin-only alert for classroom risk review spikes, blocked sessions, held rewards, and blocked tutor traffic.',
  ARRAY['in_app']::TEXT[],
  'Classroom operations alert',
  '{{message_body}}',
  'Classroom operations alert',
  '{{message_body}}',
  NULL,
  TRUE,
  '{"phase":"phase_19","scope":"classroom_observability"}'::jsonb
)
ON CONFLICT (key) DO NOTHING;
