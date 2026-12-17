-- 075_reward_vault_operations_automation.sql
-- Phase 23: scheduled expiry sweep and reminder dispatch for promotional reward reservations.

CREATE INDEX IF NOT EXISTS idx_reward_reservations_ops_active_expiry
  ON promotional_reward_reservations (status, expires_at)
  WHERE status IN ('pending_unlock', 'reserved');

CREATE OR REPLACE FUNCTION public.promotional_reward_run_ops(
  p_batch_size INTEGER DEFAULT 200
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_batch_size, 200), 1000));
  v_expired_count INTEGER := 0;
  v_users_checked INTEGER := 0;
  v_milestones_sent INTEGER := 0;
  v_user_id UUID;
  v_notify JSONB;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  WITH due AS (
    SELECT prr.id
    FROM promotional_reward_reservations prr
    WHERE prr.status IN ('pending_unlock', 'reserved')
      AND prr.expires_at <= CURRENT_TIMESTAMP
    ORDER BY prr.expires_at ASC
    LIMIT v_limit
    FOR UPDATE SKIP LOCKED
  ),
  expired AS (
    UPDATE promotional_reward_reservations prr
    SET status = 'expired',
        updated_at = CURRENT_TIMESTAMP
    FROM due
    WHERE prr.id = due.id
    RETURNING prr.id, prr.user_id, prr.amount, prr.currency, prr.expires_at
  ),
  failed_requirements AS (
    UPDATE promotional_reward_requirements prq
    SET requirement_status = 'failed',
        completed_value = 0,
        updated_at = CURRENT_TIMESTAMP
    FROM expired e
    WHERE prq.reservation_id = e.id
      AND prq.requirement_key = 'not_expired'
    RETURNING prq.id
  ),
  logged_events AS (
    INSERT INTO promotional_reward_events (reservation_id, event_type, actor_user_id, event_payload)
    SELECT e.id,
           'reward_expired',
           NULL,
           jsonb_build_object(
             'amount', e.amount,
             'currency', e.currency,
             'expires_at', e.expires_at,
             'source', 'reward_vault_ops'
           )
    FROM expired e
    RETURNING id
  )
  SELECT COUNT(*)::INTEGER INTO v_expired_count FROM expired;

  FOR v_user_id IN
    SELECT DISTINCT prr.user_id
    FROM promotional_reward_reservations prr
    LEFT JOIN LATERAL (
      SELECT
        COUNT(*) FILTER (WHERE prq.requirement_status <> 'completed') AS incomplete_count,
        COUNT(*) FILTER (
          WHERE prq.requirement_status = 'pending'
            AND prq.requirement_key <> 'not_expired'
        ) AS pending_count
      FROM promotional_reward_requirements prq
      WHERE prq.reservation_id = prr.id
    ) req ON TRUE
    WHERE prr.user_id IS NOT NULL
      AND prr.status IN ('pending_unlock', 'reserved')
      AND prr.expires_at > CURRENT_TIMESTAMP
      -- Do not call notify while this user has unprocessed overdue reservations.
      -- notify refreshes requirements and would expire them without a reward_expired event.
      AND NOT EXISTS (
        SELECT 1
        FROM promotional_reward_reservations overdue
        WHERE overdue.user_id = prr.user_id
          AND overdue.status IN ('pending_unlock', 'reserved')
          AND overdue.expires_at <= CURRENT_TIMESTAMP
      )
      AND (
        (
          prr.expires_at <= CURRENT_TIMESTAMP + INTERVAL '24 hours'
          AND NOT EXISTS (
            SELECT 1
            FROM promotional_reward_milestone_notifications m
            WHERE m.reservation_id = prr.id
              AND m.milestone = 'expiring_soon'
          )
        )
        OR (
          req.incomplete_count = 1
          AND req.pending_count = 1
          AND NOT EXISTS (
            SELECT 1
            FROM promotional_reward_milestone_notifications m
            WHERE m.reservation_id = prr.id
              AND m.milestone = 'step_remaining'
          )
        )
      )
    ORDER BY prr.user_id
    LIMIT v_limit
  LOOP
    v_users_checked := v_users_checked + 1;
    v_notify := public.promotional_reward_notify_milestones(v_user_id);
    IF COALESCE((v_notify ->> 'ok')::BOOLEAN, FALSE) THEN
      v_milestones_sent := v_milestones_sent + COALESCE((v_notify ->> 'sent_count')::INTEGER, 0);
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'batch_size', v_limit,
    'expired_count', v_expired_count,
    'users_checked', v_users_checked,
    'milestones_sent', v_milestones_sent
  );
END;
$$;

REVOKE ALL ON FUNCTION public.promotional_reward_run_ops(INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promotional_reward_run_ops(INTEGER) FROM anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.promotional_reward_run_ops(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.promotional_reward_run_ops(INTEGER) TO service_role;
