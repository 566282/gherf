-- 074_reward_vault_milestone_notifications.sql
-- Phase 17: server-side reward vault milestone dispatch and cross-device dedupe.

CREATE TABLE IF NOT EXISTS promotional_reward_milestone_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES promotional_reward_reservations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  milestone TEXT NOT NULL CHECK (milestone IN ('step_remaining', 'expiring_soon', 'unlocked')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (reservation_id, milestone)
);

CREATE INDEX IF NOT EXISTS idx_reward_milestone_notifications_user_sent
  ON promotional_reward_milestone_notifications (user_id, sent_at DESC);

ALTER TABLE promotional_reward_milestone_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE promotional_reward_milestone_notifications FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS reward_milestone_notifications_select_own_or_admin ON promotional_reward_milestone_notifications;
CREATE POLICY reward_milestone_notifications_select_own_or_admin ON promotional_reward_milestone_notifications
  FOR SELECT USING (
    auth.uid() = user_id
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS reward_milestone_notifications_manage_admin ON promotional_reward_milestone_notifications;
CREATE POLICY reward_milestone_notifications_manage_admin ON promotional_reward_milestone_notifications
  FOR ALL USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

CREATE OR REPLACE FUNCTION public.promotional_reward_dispatch_milestone(
  p_reservation_id UUID,
  p_user_id UUID,
  p_milestone TEXT
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reservation promotional_reward_reservations%ROWTYPE;
  v_template_key TEXT;
  v_title TEXT;
  v_message TEXT;
  v_type TEXT;
  v_amount_label TEXT;
  v_milestone_id UUID;
  v_channel TEXT;
  v_inserted INTEGER := 0;
BEGIN
  IF p_milestone IS NULL OR p_milestone NOT IN ('step_remaining', 'expiring_soon', 'unlocked') THEN
    RETURN 0;
  END IF;

  SELECT * INTO v_reservation
  FROM promotional_reward_reservations
  WHERE id = p_reservation_id
    AND user_id = p_user_id
  LIMIT 1;

  IF v_reservation.id IS NULL THEN
    RETURN 0;
  END IF;

  v_amount_label := v_reservation.currency || ' ' || TO_CHAR(v_reservation.amount, 'FM999999999999990.00');

  IF p_milestone = 'unlocked' THEN
    v_template_key := 'reward_vault_unlocked';
    v_title := 'Your reward is unlocked';
    v_message := 'Your reserved reward passed all unlock requirements and was released to your wallet.';
    v_type := 'success';
  ELSIF p_milestone = 'expiring_soon' THEN
    v_template_key := 'reward_vault_expiring_soon';
    v_title := 'Your reserved reward expires soon';
    v_message := 'Your ' || v_amount_label || ' reward expires soon. Finish the remaining steps in your reward vault.';
    v_type := 'warning';
  ELSE
    v_template_key := 'reward_vault_step_remaining';
    v_title := 'One step left to unlock your reward';
    v_message := 'Your ' || v_amount_label || ' reward is one step away. Complete the last requirement to unlock it.';
    v_type := 'warning';
  END IF;

  INSERT INTO promotional_reward_milestone_notifications (
    reservation_id,
    user_id,
    milestone,
    metadata
  )
  VALUES (
    v_reservation.id,
    p_user_id,
    p_milestone,
    jsonb_build_object(
      'amount', v_reservation.amount,
      'currency', v_reservation.currency,
      'expires_at', v_reservation.expires_at
    )
  )
  ON CONFLICT (reservation_id, milestone) DO NOTHING
  RETURNING id INTO v_milestone_id;

  IF v_milestone_id IS NULL THEN
    RETURN 0;
  END IF;

  FOREACH v_channel IN ARRAY ARRAY['in_app', 'email', 'push']
  LOOP
    INSERT INTO notification_queue (
      user_id,
      title,
      message,
      type,
      channel,
      category,
      template_key,
      status,
      metadata
    )
    VALUES (
      p_user_id,
      v_title,
      v_message,
      v_type,
      v_channel,
      'transactional',
      v_template_key,
      'queued',
      jsonb_build_object(
        'source', 'reward_vault_milestone',
        'milestone', p_milestone,
        'channel', v_channel,
        'reservationId', v_reservation.id,
        'amount', v_reservation.amount,
        'currency', v_reservation.currency,
        'expiresAt', v_reservation.expires_at
      )
    );
    v_inserted := v_inserted + 1;
  END LOOP;

  UPDATE promotional_reward_milestone_notifications
  SET metadata = metadata || jsonb_build_object('queued_channels', v_inserted)
  WHERE id = v_milestone_id;

  RETURN 1;
END;
$$;

CREATE OR REPLACE FUNCTION public.promotional_reward_notify_milestones(
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reservation RECORD;
  v_incomplete_count INTEGER;
  v_pending_count INTEGER;
  v_next_blocking_step TEXT;
  v_events JSONB := '[]'::jsonb;
  v_sent_count INTEGER := 0;
  v_dispatch INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_required');
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id AND NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  PERFORM public.promotional_reward_refresh_requirements(p_user_id);

  FOR v_reservation IN
    SELECT *
    FROM promotional_reward_reservations
    WHERE user_id = p_user_id
      AND status IN ('pending_unlock', 'reserved')
      AND expires_at > CURRENT_TIMESTAMP
    ORDER BY created_at DESC
  LOOP
    SELECT
      COUNT(*),
      COUNT(*) FILTER (WHERE prq.requirement_status = 'pending')
    INTO v_incomplete_count, v_pending_count
    FROM promotional_reward_requirements prq
    WHERE prq.reservation_id = v_reservation.id
      AND prq.requirement_status <> 'completed';

    SELECT prq.requirement_key INTO v_next_blocking_step
    FROM promotional_reward_requirements prq
    WHERE prq.reservation_id = v_reservation.id
      AND prq.requirement_status <> 'completed'
    ORDER BY CASE prq.requirement_key
      WHEN 'registration_complete' THEN 1
      WHEN 'verification_complete' THEN 2
      WHEN 'qualifying_referrals' THEN 3
      WHEN 'membership_purchase' THEN 4
      WHEN 'not_expired' THEN 5
      ELSE 99
    END
    LIMIT 1;

    IF v_incomplete_count = 1
      AND v_pending_count = 1
      AND v_next_blocking_step IS DISTINCT FROM 'not_expired'
    THEN
      v_dispatch := public.promotional_reward_dispatch_milestone(v_reservation.id, p_user_id, 'step_remaining');
      IF v_dispatch > 0 THEN
        v_sent_count := v_sent_count + v_dispatch;
        v_events := v_events || jsonb_build_array(
          jsonb_build_object('reservationId', v_reservation.id, 'milestone', 'step_remaining')
        );
      END IF;
    END IF;

    IF v_reservation.expires_at - CURRENT_TIMESTAMP <= INTERVAL '24 hours' THEN
      v_dispatch := public.promotional_reward_dispatch_milestone(v_reservation.id, p_user_id, 'expiring_soon');
      IF v_dispatch > 0 THEN
        v_sent_count := v_sent_count + v_dispatch;
        v_events := v_events || jsonb_build_array(
          jsonb_build_object('reservationId', v_reservation.id, 'milestone', 'expiring_soon')
        );
      END IF;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('ok', true, 'sent_count', v_sent_count, 'events', v_events);
END;
$$;

CREATE OR REPLACE FUNCTION public.promotional_reward_release(
  p_reservation_id UUID,
  p_user_id UUID DEFAULT auth.uid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reservation promotional_reward_reservations%ROWTYPE;
  v_blocking_count INTEGER;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'user_required');
  END IF;

  IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id AND NOT public.is_super_admin() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'forbidden');
  END IF;

  SELECT * INTO v_reservation
  FROM promotional_reward_reservations
  WHERE id = p_reservation_id
    AND user_id = p_user_id
  LIMIT 1;

  IF v_reservation.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'reservation_not_found');
  END IF;

  IF v_reservation.status IN ('released', 'expired', 'revoked') THEN
    RETURN jsonb_build_object('ok', false, 'error', 'reservation_not_releasable', 'status', v_reservation.status);
  END IF;

  PERFORM public.promotional_reward_refresh_requirements(p_user_id);

  SELECT COUNT(*) INTO v_blocking_count
  FROM promotional_reward_requirements
  WHERE reservation_id = v_reservation.id
    AND requirement_status <> 'completed';

  IF v_blocking_count > 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'requirements_incomplete');
  END IF;

  UPDATE promotional_reward_reservations
  SET status = 'released',
      released_at = CURRENT_TIMESTAMP,
      updated_at = CURRENT_TIMESTAMP
  WHERE id = v_reservation.id;

  UPDATE profiles
  SET reward_balance = COALESCE(reward_balance, 0) + v_reservation.amount,
      wallet_balance = COALESCE(wallet_balance, 0) + v_reservation.amount
  WHERE id = p_user_id;

  PERFORM public.promotional_spin_log_event(v_reservation.id, 'reward_released', p_user_id, jsonb_build_object('amount', v_reservation.amount));

  BEGIN
    PERFORM public.promotional_reward_dispatch_milestone(v_reservation.id, p_user_id, 'unlocked');
  EXCEPTION
    WHEN others THEN
      -- A milestone notification must not block reward release.
      NULL;
  END;

  RETURN jsonb_build_object('ok', true, 'reservation_id', v_reservation.id, 'released_amount', v_reservation.amount, 'currency', v_reservation.currency);
END;
$$;

REVOKE ALL ON FUNCTION public.promotional_reward_dispatch_milestone(UUID, UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promotional_reward_dispatch_milestone(UUID, UUID, TEXT) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.promotional_reward_notify_milestones(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promotional_reward_notify_milestones(UUID) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.promotional_reward_release(UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.promotional_reward_release(UUID, UUID) FROM anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.promotional_reward_notify_milestones(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.promotional_reward_release(UUID, UUID) TO authenticated;
