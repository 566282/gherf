-- 072_notification_delivery_receipts_and_dead_letter.sql
-- Phase 9.4/9.5: delivery receipts, per-channel retry policies, exponential backoff, and dead-letter handling.

ALTER TABLE notification_queue
  ADD COLUMN IF NOT EXISTS next_attempt_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS dead_lettered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_delivery_status TEXT;

CREATE INDEX IF NOT EXISTS idx_notification_queue_next_attempt
  ON notification_queue (status, next_attempt_at, scheduled_for);

CREATE TABLE IF NOT EXISTS notification_delivery_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  queue_id UUID REFERENCES notification_queue(id) ON DELETE SET NULL,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  channel TEXT NOT NULL,
  receipt_type TEXT NOT NULL CHECK (receipt_type IN ('sent', 'delivered', 'bounced', 'failed', 'opened', 'clicked')),
  provider_event_id TEXT UNIQUE,
  provider_message_id TEXT,
  error_message TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notification_delivery_receipts_queue
  ON notification_delivery_receipts (queue_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_receipts_user
  ON notification_delivery_receipts (user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_notification_delivery_receipts_channel_type
  ON notification_delivery_receipts (channel, receipt_type, occurred_at DESC);

ALTER TABLE notification_delivery_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_delivery_receipts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_delivery_receipts_select_own_or_admin ON notification_delivery_receipts;
CREATE POLICY notification_delivery_receipts_select_own_or_admin ON notification_delivery_receipts
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS notification_delivery_receipts_manage_admin ON notification_delivery_receipts;
CREATE POLICY notification_delivery_receipts_manage_admin ON notification_delivery_receipts
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE TABLE IF NOT EXISTS notification_channel_retry_policies (
  channel TEXT PRIMARY KEY CHECK (channel IN ('in_app', 'email', 'push', 'sms', 'whatsapp', 'telegram')),
  max_retries INTEGER NOT NULL DEFAULT 3 CHECK (max_retries >= 0),
  base_delay_seconds INTEGER NOT NULL DEFAULT 60 CHECK (base_delay_seconds >= 0),
  backoff_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 2 CHECK (backoff_multiplier >= 1),
  max_delay_seconds INTEGER NOT NULL DEFAULT 3600 CHECK (max_delay_seconds >= 0),
  is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO notification_channel_retry_policies (channel, max_retries, base_delay_seconds, backoff_multiplier, max_delay_seconds, is_enabled)
VALUES
  ('in_app', 2, 30, 2, 300, TRUE),
  ('email', 5, 60, 2, 3600, TRUE),
  ('push', 4, 30, 2, 1800, TRUE),
  ('sms', 3, 120, 2, 3600, TRUE),
  ('whatsapp', 3, 120, 2, 3600, TRUE),
  ('telegram', 3, 60, 2, 3600, TRUE)
ON CONFLICT (channel) DO NOTHING;

ALTER TABLE notification_channel_retry_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_channel_retry_policies FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notification_channel_retry_policies_read_authenticated ON notification_channel_retry_policies;
CREATE POLICY notification_channel_retry_policies_read_authenticated ON notification_channel_retry_policies
  FOR SELECT USING (auth.role() = 'authenticated');

DROP POLICY IF EXISTS notification_channel_retry_policies_manage_admin ON notification_channel_retry_policies;
CREATE POLICY notification_channel_retry_policies_manage_admin ON notification_channel_retry_policies
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP TRIGGER IF EXISTS notification_channel_retry_policies_updated_at ON notification_channel_retry_policies;
CREATE TRIGGER notification_channel_retry_policies_updated_at BEFORE UPDATE ON notification_channel_retry_policies
FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE FUNCTION public.notification_retry_delay_seconds(
  p_channel TEXT,
  p_attempt INTEGER
)
RETURNS INTEGER
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT LEAST(
        max_delay_seconds,
        GREATEST(0, ROUND(base_delay_seconds * POWER(backoff_multiplier, GREATEST(COALESCE(p_attempt, 1) - 1, 0)))::INTEGER)
      )
      FROM notification_channel_retry_policies
      WHERE channel = p_channel
    ),
    60
  );
$$;

GRANT EXECUTE ON FUNCTION public.notification_retry_delay_seconds(TEXT, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.process_notification_queue(p_limit INTEGER DEFAULT 25)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  queue_row RECORD;
  processed_count INTEGER := 0;
  next_status TEXT;
  next_attempt TIMESTAMPTZ;
  max_retry_attempts INTEGER;
  attempt_number INTEGER;
BEGIN
  FOR queue_row IN
    SELECT *
    FROM notification_queue
    WHERE status IN ('queued', 'retry')
      AND (scheduled_for IS NULL OR scheduled_for <= CURRENT_TIMESTAMP)
      AND (next_attempt_at IS NULL OR next_attempt_at <= CURRENT_TIMESTAMP)
    ORDER BY scheduled_for NULLS FIRST, created_at ASC
    LIMIT p_limit
    FOR UPDATE SKIP LOCKED
  LOOP
    BEGIN
      INSERT INTO user_notifications (
        user_id,
        title,
        message,
        type,
        channel,
        category,
        template_key,
        is_promotional,
        metadata
      )
      VALUES (
        queue_row.user_id,
        queue_row.title,
        queue_row.message,
        queue_row.type,
        queue_row.channel,
        queue_row.category,
        queue_row.template_key,
        FALSE,
        COALESCE(queue_row.metadata, '{}'::jsonb)
      );

      UPDATE notification_queue
      SET status = 'sent',
          sent_at = CURRENT_TIMESTAMP,
          last_error = NULL,
          next_attempt_at = NULL,
          dead_lettered_at = NULL,
          last_delivery_status = 'sent',
          updated_at = CURRENT_TIMESTAMP
      WHERE id = queue_row.id;

      INSERT INTO notification_delivery_receipts (
        queue_id,
        user_id,
        channel,
        receipt_type,
        metadata
      )
      VALUES (
        queue_row.id,
        queue_row.user_id,
        queue_row.channel,
        'sent',
        jsonb_build_object('source', 'process_notification_queue')
      );

      processed_count := processed_count + 1;
    EXCEPTION
      WHEN others THEN
        SELECT COALESCE(MAX(p.max_retries), queue_row.max_retries)
        INTO max_retry_attempts
        FROM notification_channel_retry_policies p
        WHERE p.channel = queue_row.channel
          AND p.is_enabled = TRUE;

        IF max_retry_attempts IS NULL THEN
          max_retry_attempts := queue_row.max_retries;
        END IF;

        attempt_number := queue_row.retry_count + 1;

        IF attempt_number >= GREATEST(max_retry_attempts, 1) THEN
          next_status := 'failed';
          next_attempt := NULL;
        ELSE
          next_status := 'retry';
          next_attempt := CURRENT_TIMESTAMP + make_interval(
            secs => public.notification_retry_delay_seconds(queue_row.channel, attempt_number)
          );
        END IF;

        UPDATE notification_queue
        SET status = next_status,
            retry_count = attempt_number,
            max_retries = max_retry_attempts,
            last_error = SQLERRM,
            next_attempt_at = next_attempt,
            dead_lettered_at = CASE WHEN next_status = 'failed' THEN CURRENT_TIMESTAMP ELSE NULL END,
            last_delivery_status = 'failed',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = queue_row.id;

        INSERT INTO notification_retry_history (
          queue_id,
          attempt_number,
          status,
          error_message,
          metadata
        )
        VALUES (
          queue_row.id,
          attempt_number,
          'failed',
          SQLERRM,
          jsonb_build_object(
            'user_id', queue_row.user_id,
            'title', queue_row.title,
            'channel', queue_row.channel,
            'category', queue_row.category,
            'scheduled_for', queue_row.scheduled_for,
            'next_attempt_at', next_attempt,
            'dead_lettered', next_status = 'failed'
          ) || COALESCE(queue_row.metadata, '{}'::jsonb)
        );

        INSERT INTO notification_delivery_receipts (
          queue_id,
          user_id,
          channel,
          receipt_type,
          error_message,
          metadata
        )
        VALUES (
          queue_row.id,
          queue_row.user_id,
          queue_row.channel,
          'failed',
          SQLERRM,
          jsonb_build_object(
            'attempt_number', attempt_number,
            'dead_lettered', next_status = 'failed',
            'next_attempt_at', next_attempt
          )
        );
    END;
  END LOOP;

  RETURN processed_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.retry_notification_queue_item(p_queue_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE notification_queue
  SET status = 'queued',
      retry_count = retry_count + 1,
      last_error = NULL,
      dead_lettered_at = NULL,
      next_attempt_at = NULL,
      scheduled_for = COALESCE(scheduled_for, CURRENT_TIMESTAMP),
      updated_at = CURRENT_TIMESTAMP
  WHERE id = p_queue_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.requeue_notification_dead_letter(p_queue_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE notification_queue
  SET status = 'queued',
      retry_count = 0,
      last_error = NULL,
      dead_lettered_at = NULL,
      next_attempt_at = NULL,
      scheduled_for = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = p_queue_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_notification_delivery_receipt(
  p_queue_id UUID,
  p_user_id UUID,
  p_channel TEXT,
  p_receipt_type TEXT,
  p_provider_event_id TEXT DEFAULT NULL,
  p_provider_message_id TEXT DEFAULT NULL,
  p_error_message TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb,
  p_occurred_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  receipt_id UUID;
BEGIN
  INSERT INTO notification_delivery_receipts (
    queue_id,
    user_id,
    channel,
    receipt_type,
    provider_event_id,
    provider_message_id,
    error_message,
    metadata,
    occurred_at
  )
  VALUES (
    p_queue_id,
    p_user_id,
    p_channel,
    p_receipt_type,
    p_provider_event_id,
    p_provider_message_id,
    p_error_message,
    COALESCE(p_metadata, '{}'::jsonb),
    COALESCE(p_occurred_at, CURRENT_TIMESTAMP)
  )
  ON CONFLICT (provider_event_id) DO NOTHING
  RETURNING id INTO receipt_id;

  IF receipt_id IS NULL AND p_provider_event_id IS NOT NULL THEN
    SELECT id INTO receipt_id
    FROM notification_delivery_receipts
    WHERE provider_event_id = p_provider_event_id;
  END IF;

  IF p_queue_id IS NOT NULL THEN
    UPDATE notification_queue
    SET last_delivery_status = p_receipt_type,
        last_error = CASE
          WHEN p_receipt_type IN ('failed', 'bounced') THEN COALESCE(p_error_message, last_error)
          ELSE last_error
        END,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = p_queue_id;
  END IF;

  RETURN receipt_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.process_notification_queue(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.retry_notification_queue_item(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.requeue_notification_dead_letter(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_notification_delivery_receipt(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TIMESTAMPTZ) TO authenticated;
