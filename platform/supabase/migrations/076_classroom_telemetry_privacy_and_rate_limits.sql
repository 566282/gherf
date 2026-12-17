-- 076_classroom_telemetry_privacy_and_rate_limits.sql
-- Phase 19 readiness: rate limits for session/event telemetry and PII redaction controls.

INSERT INTO platform_settings (key, value, description)
VALUES (
  'classroom_telemetry_policy',
  '{"sessionStartLimit":10,"sessionStartWindowSeconds":300,"eventLimit":120,"eventWindowSeconds":60,"maxPayloadBytes":16384}'::jsonb,
  'Classroom telemetry rate limits and payload privacy controls.'
)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_text(
  p_text TEXT
)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT left(
    regexp_replace(
      regexp_replace(
        regexp_replace(COALESCE(p_text, ''), '[[:cntrl:]]', '', 'g'),
        '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+[.][A-Za-z]{2,}',
        '[redacted-email]',
        'g'
      ),
      '([+]?[0-9]{1,3}[ .-]?)?[(]?[0-9]{3}[)]?[ .-]?[0-9]{3}[ .-]?[0-9]{4}',
      '[redacted-phone]',
      'g'
    ),
    512
  );
$$;

CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_payload(
  p_payload JSONB,
  p_depth INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_pair RECORD;
  v_key TEXT;
  v_norm_key TEXT;
  v_value JSONB;
  v_text TEXT;
  v_sanitized_text TEXT;
  v_result JSONB;
  v_items JSONB := '[]'::jsonb;
BEGIN
  IF p_payload IS NULL THEN
    RETURN '{}'::jsonb;
  END IF;

  IF p_depth > 6 THEN
    RETURN to_jsonb('[redacted-depth]'::text);
  END IF;

  IF jsonb_typeof(p_payload) = 'object' THEN
    v_result := '{}'::jsonb;
    FOR v_pair IN SELECT key, value FROM jsonb_each(p_payload)
    LOOP
      v_key := v_pair.key;
      v_value := v_pair.value;
      v_norm_key := regexp_replace(lower(COALESCE(v_key, '')), '[^a-z0-9]', '', 'g');

      IF v_norm_key = '' THEN
        CONTINUE;
      END IF;

      v_key := public.learning_sanitize_telemetry_text(v_key);
      IF v_key IN ('__proto__', 'constructor', 'prototype') THEN
        CONTINUE;
      END IF;

      IF v_key NOT IN ('[redacted]', '[redacted-email]', '[redacted-phone]', '[redacted-depth]')
        AND (
          v_norm_key IN (
            'email', 'emailaddress', 'useremail', 'contactemail',
            'phone', 'phonenumber', 'telephone', 'mobile', 'mobilenumber',
            'fullname', 'firstname', 'lastname', 'username', 'displayname',
            'dateofbirth', 'dob', 'ssn', 'socialsecuritynumber', 'nationalid',
            'passport', 'passportnumber', 'address', 'homeaddress', 'streetaddress',
            'ip', 'ipaddress', 'clientip', 'remoteip', 'ipv4', 'ipv6',
            'latitude', 'longitude', 'lat', 'lng', 'geolocation', 'gps', 'location',
            'token', 'accesstoken', 'refreshtoken', 'apitoken', 'sessiontoken', 'authtoken',
            'password', 'secret', 'authorization', 'cookie',
            'devicefingerprint', 'fingerprint', 'userid', 'profileid'
          )
          OR v_norm_key LIKE '%email%'
          OR v_norm_key LIKE '%phone%'
          OR v_norm_key LIKE '%mobile%'
          OR v_norm_key LIKE '%password%'
          OR v_norm_key LIKE '%secret%'
          OR v_norm_key LIKE '%passport%'
          OR v_norm_key LIKE '%address%'
          OR v_norm_key LIKE '%fingerprint%'
          OR v_norm_key LIKE '%authorization%'
          OR v_norm_key LIKE '%cookie%'
          OR v_norm_key LIKE '%ssn%'
          OR v_norm_key LIKE '%dateofbirth%'
          OR v_norm_key LIKE '%nationalid%'
          OR v_norm_key LIKE '%geolocation%'
          OR v_norm_key LIKE '%token%'
        )
      THEN
        v_result := v_result || jsonb_build_object(v_key, '[redacted]'::text);
      ELSIF jsonb_typeof(v_value) IN ('object', 'array') THEN
        v_result := v_result || jsonb_build_object(
          v_key,
          public.learning_sanitize_telemetry_payload(v_value, p_depth + 1)
        );
      ELSIF jsonb_typeof(v_value) = 'string' THEN
        v_text := v_value #>> '{}';
        v_sanitized_text := public.learning_sanitize_telemetry_text(v_text);
        v_result := v_result || jsonb_build_object(v_key, v_sanitized_text);
      ELSE
        v_result := v_result || jsonb_build_object(v_key, v_value);
      END IF;
    END LOOP;
    RETURN v_result;
  ELSIF jsonb_typeof(p_payload) = 'array' THEN
    FOR v_pair IN
      SELECT elem.value AS item
      FROM jsonb_array_elements(p_payload) WITH ORDINALITY AS elem(value, ord)
      WHERE elem.ord <= 50
      ORDER BY elem.ord
    LOOP
      v_value := v_pair.item;
      IF jsonb_typeof(v_value) IN ('object', 'array') THEN
        v_items := v_items || jsonb_build_array(
          public.learning_sanitize_telemetry_payload(v_value, p_depth + 1)
        );
      ELSIF jsonb_typeof(v_value) = 'string' THEN
        v_text := v_value #>> '{}';
        v_sanitized_text := public.learning_sanitize_telemetry_text(v_text);
        v_items := v_items || jsonb_build_array(v_sanitized_text);
      ELSE
        v_items := v_items || jsonb_build_array(v_value);
      END IF;
    END LOOP;
    RETURN v_items;
  ELSIF jsonb_typeof(p_payload) = 'string' THEN
    v_text := p_payload #>> '{}';
    v_sanitized_text := public.learning_sanitize_telemetry_text(v_text);
    RETURN to_jsonb(v_sanitized_text);
  END IF;

  RETURN p_payload;
END;
$$;

CREATE OR REPLACE FUNCTION public.learning_sanitize_telemetry_source(
  p_source TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_source TEXT;
BEGIN
  v_source := public.learning_sanitize_telemetry_text(COALESCE(p_source, 'web'));
  v_source := left(regexp_replace(v_source, '[^A-Za-z0-9_.:-]', '', 'g'), 64);
  RETURN COALESCE(NULLIF(v_source, ''), 'web');
END;
$$;

CREATE OR REPLACE FUNCTION public.learning_telemetry_policy_int(
  p_key TEXT,
  p_fallback INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_policy JSONB;
  v_raw TEXT;
  v_parsed INTEGER;
BEGIN
  SELECT value INTO v_policy
  FROM platform_settings
  WHERE key = 'classroom_telemetry_policy'
  LIMIT 1;

  IF v_policy IS NULL OR jsonb_typeof(v_policy) <> 'object' THEN
    RETURN GREATEST(1, COALESCE(p_fallback, 1));
  END IF;

  v_raw := v_policy ->> p_key;
  IF v_raw IS NULL THEN
    RETURN GREATEST(1, COALESCE(p_fallback, 1));
  END IF;

  BEGIN
    v_parsed := v_raw::INTEGER;
  EXCEPTION
    WHEN others THEN
      RETURN GREATEST(1, COALESCE(p_fallback, 1));
  END;

  IF v_parsed IS NULL OR v_parsed < 1 THEN
    RETURN GREATEST(1, COALESCE(p_fallback, 1));
  END IF;

  RETURN v_parsed;
END;
$$;

CREATE OR REPLACE FUNCTION public.learning_check_telemetry_rate_limit(
  p_scope TEXT,
  p_identifier TEXT,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS TABLE(allowed BOOLEAN, retry_after_seconds INTEGER)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_identifier_hash TEXT;
  v_bucket security_rate_limit_buckets%ROWTYPE;
  v_now TIMESTAMPTZ := CURRENT_TIMESTAMP;
  v_limit INTEGER := GREATEST(1, COALESCE(p_limit, 1));
  v_window_seconds INTEGER := GREATEST(1, COALESCE(p_window_seconds, 60));
BEGIN
  v_identifier_hash := encode(sha256(convert_to(COALESCE(p_identifier, ''), 'UTF8')), 'hex');

  INSERT INTO security_rate_limit_buckets (
    scope,
    identifier_hash,
    window_started_at,
    request_count,
    blocked_until
  )
  VALUES (p_scope, v_identifier_hash, v_now, 0, NULL)
  ON CONFLICT (scope, identifier_hash) DO NOTHING;

  SELECT *
  INTO v_bucket
  FROM security_rate_limit_buckets
  WHERE scope = p_scope
    AND identifier_hash = v_identifier_hash
  FOR UPDATE;

  IF v_bucket.blocked_until IS NOT NULL AND v_bucket.blocked_until > v_now THEN
    RETURN QUERY SELECT FALSE, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_bucket.blocked_until - v_now)))::INTEGER);
    RETURN;
  END IF;

  IF v_bucket.window_started_at IS NULL
    OR EXTRACT(EPOCH FROM (v_now - v_bucket.window_started_at)) >= v_window_seconds
  THEN
    UPDATE security_rate_limit_buckets
    SET window_started_at = v_now,
        request_count = 1,
        blocked_until = NULL,
        updated_at = v_now
    WHERE id = v_bucket.id;

    RETURN QUERY SELECT TRUE, 0;
    RETURN;
  END IF;

  IF v_bucket.request_count + 1 > v_limit THEN
    RETURN QUERY SELECT FALSE, GREATEST(
      1,
      CEIL(v_window_seconds - EXTRACT(EPOCH FROM (v_now - v_bucket.window_started_at)))::INTEGER
    );
    RETURN;
  END IF;

  UPDATE security_rate_limit_buckets
  SET request_count = v_bucket.request_count + 1,
      updated_at = v_now
  WHERE id = v_bucket.id;

  RETURN QUERY SELECT TRUE, 0;
END;
$$;

CREATE OR REPLACE FUNCTION public.learning_enforce_session_telemetry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed BOOLEAN;
  v_retry_after INTEGER;
  v_max_bytes INTEGER;
BEGIN
  NEW.metadata := public.learning_sanitize_telemetry_payload(COALESCE(NEW.metadata, '{}'::jsonb), 0);
  v_max_bytes := public.learning_telemetry_policy_int('maxPayloadBytes', 16384);

  IF TG_OP = 'INSERT' THEN
    IF octet_length(NEW.metadata::text) > v_max_bytes THEN
      RAISE EXCEPTION 'Classroom session metadata is too large. Maximum size is % bytes.', v_max_bytes
        USING ERRCODE = 'P0001';
    END IF;

    SELECT limits.allowed, limits.retry_after_seconds
    INTO v_allowed, v_retry_after
    FROM public.learning_check_telemetry_rate_limit(
      'classroom_telemetry_session_start',
      NEW.user_id::text,
      public.learning_telemetry_policy_int('sessionStartLimit', 10),
      public.learning_telemetry_policy_int('sessionStartWindowSeconds', 300)
    ) AS limits;

    IF NOT COALESCE(v_allowed, FALSE) THEN
      RAISE EXCEPTION 'Classroom session start rate limit exceeded. Retry after % seconds.', COALESCE(v_retry_after, 1)
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF NEW.metadata IS DISTINCT FROM OLD.metadata THEN
    IF octet_length(NEW.metadata::text) > v_max_bytes THEN
      RAISE EXCEPTION 'Classroom session metadata is too large. Maximum size is % bytes.', v_max_bytes
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.learning_enforce_event_telemetry()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_allowed BOOLEAN;
  v_retry_after INTEGER;
  v_max_bytes INTEGER;
BEGIN
  NEW.payload := public.learning_sanitize_telemetry_payload(COALESCE(NEW.payload, '{}'::jsonb), 0);
  NEW.source := public.learning_sanitize_telemetry_source(NEW.source);

  v_max_bytes := public.learning_telemetry_policy_int('maxPayloadBytes', 16384);

  IF TG_OP = 'INSERT' THEN
    IF octet_length(NEW.payload::text) > v_max_bytes THEN
      RAISE EXCEPTION 'Classroom event payload is too large. Maximum size is % bytes.', v_max_bytes
        USING ERRCODE = 'P0001';
    END IF;

    SELECT limits.allowed, limits.retry_after_seconds
    INTO v_allowed, v_retry_after
    FROM public.learning_check_telemetry_rate_limit(
      'classroom_telemetry_event',
      NEW.user_id::text,
      public.learning_telemetry_policy_int('eventLimit', 120),
      public.learning_telemetry_policy_int('eventWindowSeconds', 60)
    ) AS limits;

    IF NOT COALESCE(v_allowed, FALSE) THEN
      RAISE EXCEPTION 'Classroom telemetry event rate limit exceeded. Retry after % seconds.', COALESCE(v_retry_after, 1)
        USING ERRCODE = 'P0001';
    END IF;
  ELSIF NEW.payload IS DISTINCT FROM OLD.payload THEN
    IF octet_length(NEW.payload::text) > v_max_bytes THEN
      RAISE EXCEPTION 'Classroom event payload is too large. Maximum size is % bytes.', v_max_bytes
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- Scrub PII from existing rows before enabling trigger protection for new writes.
UPDATE public.learning_sessions
SET metadata = public.learning_sanitize_telemetry_payload(metadata, 0)
WHERE metadata IS DISTINCT FROM public.learning_sanitize_telemetry_payload(metadata, 0);

UPDATE public.learning_events
SET payload = public.learning_sanitize_telemetry_payload(payload, 0)
WHERE payload IS DISTINCT FROM public.learning_sanitize_telemetry_payload(payload, 0);

UPDATE public.learning_events
SET source = public.learning_sanitize_telemetry_source(source)
WHERE source IS DISTINCT FROM public.learning_sanitize_telemetry_source(source);

DROP TRIGGER IF EXISTS learning_sessions_pii_rate_limit ON public.learning_sessions;
CREATE TRIGGER learning_sessions_pii_rate_limit
BEFORE INSERT OR UPDATE ON public.learning_sessions
FOR EACH ROW EXECUTE FUNCTION public.learning_enforce_session_telemetry();

DROP TRIGGER IF EXISTS learning_events_pii_rate_limit ON public.learning_events;
CREATE TRIGGER learning_events_pii_rate_limit
BEFORE INSERT OR UPDATE ON public.learning_events
FOR EACH ROW EXECUTE FUNCTION public.learning_enforce_event_telemetry();

REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_text(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_text(TEXT) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_source(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_source(TEXT) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_payload(JSONB, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_sanitize_telemetry_payload(JSONB, INTEGER) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_telemetry_policy_int(TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_telemetry_policy_int(TEXT, INTEGER) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_check_telemetry_rate_limit(TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_check_telemetry_rate_limit(TEXT, TEXT, INTEGER, INTEGER) FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_enforce_session_telemetry() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_enforce_session_telemetry() FROM anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.learning_enforce_event_telemetry() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.learning_enforce_event_telemetry() FROM anon, authenticated, service_role;
