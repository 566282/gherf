-- 077_classroom_tutor_provider_policy.sql
-- Phase 19.9 readiness: configurable AI tutor model, usage limits, and safety policy.

INSERT INTO platform_settings (key, value, description)
VALUES (
  'classroom_tutor_policy',
  '{"enabled":true,"model":"gpt-4o-mini","dailyMessageLimit":20,"maxPromptCharacters":2000,"maxResponseCharacters":6000,"maxOutputTokens":700,"temperature":0.2}'::jsonb,
  'Classroom AI tutor model policy, usage limits, and prompt safety controls.'
)
ON CONFLICT (key) DO NOTHING;
