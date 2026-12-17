-- 079_classroom_observability_cron.sql
-- Schedule the classroom observability runner every 20 minutes via Supabase cron.
-- The runner URL and service-role key are stored in Supabase Vault under the
-- names 'classroom_observability_runner_url' and
-- 'classroom_observability_service_role_key' and are read at runtime, so this
-- migration is not tied to one deployment URL.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
CREATE EXTENSION IF NOT EXISTS supabase_vault;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'classroom_observability_service_role_key'
  ) THEN
    RAISE EXCEPTION 'Missing Vault secret classroom_observability_service_role_key';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM vault.decrypted_secrets WHERE name = 'classroom_observability_runner_url'
  ) THEN
    RAISE EXCEPTION 'Missing Vault secret classroom_observability_runner_url';
  END IF;
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'classroom-observability-runner') THEN
    PERFORM cron.unschedule('classroom-observability-runner');
  END IF;
END $$;

SELECT cron.schedule(
  'classroom-observability-runner',
  '*/20 * * * *',
  $job$
  SELECT net.http_post(
    url := (
      SELECT decrypted_secret
      FROM vault.decrypted_secrets
      WHERE name = 'classroom_observability_runner_url'
    ),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (
        SELECT decrypted_secret
        FROM vault.decrypted_secrets
        WHERE name = 'classroom_observability_service_role_key'
      )
    ),
    body := '{}'::jsonb
  );
  $job$
);
