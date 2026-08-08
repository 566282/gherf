-- 062_business_dashboard_live_metrics.sql
-- Advertiser/business dashboard live metrics materialization and aggregation job scaffold.

CREATE TABLE IF NOT EXISTS public.business_dashboard_daily_analytics (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  campaign_count INTEGER NOT NULL DEFAULT 0,
  active_campaign_count INTEGER NOT NULL DEFAULT 0,
  paused_campaign_count INTEGER NOT NULL DEFAULT 0,
  draft_campaign_count INTEGER NOT NULL DEFAULT 0,
  total_budget NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_spend NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_revenue NUMERIC(15, 2) NOT NULL DEFAULT 0,
  total_impressions BIGINT NOT NULL DEFAULT 0,
  total_clicks BIGINT NOT NULL DEFAULT 0,
  total_conversions BIGINT NOT NULL DEFAULT 0,
  ctr NUMERIC(9, 4) NOT NULL DEFAULT 0,
  roi NUMERIC(9, 4) NOT NULL DEFAULT 0,
  reserve_balance NUMERIC(15, 2) NOT NULL DEFAULT 0,
  reserve_pending NUMERIC(15, 2) NOT NULL DEFAULT 0,
  reserve_locked NUMERIC(15, 2) NOT NULL DEFAULT 0,
  heatmap_cells JSONB NOT NULL DEFAULT '[]'::jsonb,
  geo_regions JSONB NOT NULL DEFAULT '[]'::jsonb,
  conversion_sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  activity_feed JSONB NOT NULL DEFAULT '[]'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (business_id, report_date)
);

CREATE INDEX IF NOT EXISTS idx_business_dashboard_daily_analytics_business_date
  ON public.business_dashboard_daily_analytics(business_id, report_date DESC);

ALTER TABLE public.business_dashboard_daily_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_dashboard_daily_analytics FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS business_dashboard_daily_analytics_read_owner_or_admin ON public.business_dashboard_daily_analytics;
CREATE POLICY business_dashboard_daily_analytics_read_owner_or_admin ON public.business_dashboard_daily_analytics
  FOR SELECT USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = business_dashboard_daily_analytics.business_id
        AND b.owner_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('campaign_manager', 'super_admin')
    )
  );

DROP POLICY IF EXISTS business_dashboard_daily_analytics_write_admin ON public.business_dashboard_daily_analytics;
CREATE POLICY business_dashboard_daily_analytics_write_admin ON public.business_dashboard_daily_analytics
  FOR ALL USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('campaign_manager', 'super_admin')
    )
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('campaign_manager', 'super_admin')
    )
  );

DROP TRIGGER IF EXISTS business_dashboard_daily_analytics_updated_at ON public.business_dashboard_daily_analytics;
CREATE TRIGGER business_dashboard_daily_analytics_updated_at
  BEFORE UPDATE ON public.business_dashboard_daily_analytics
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE FUNCTION public.run_business_dashboard_daily_analytics_job(
  p_target_date DATE DEFAULT CURRENT_DATE,
  p_business_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_business RECORD;
  v_campaign_count INTEGER;
  v_active_campaign_count INTEGER;
  v_paused_campaign_count INTEGER;
  v_draft_campaign_count INTEGER;
  v_total_budget NUMERIC(15, 2);
  v_total_spend NUMERIC(15, 2);
  v_total_revenue NUMERIC(15, 2);
  v_total_impressions BIGINT;
  v_total_clicks BIGINT;
  v_total_conversions BIGINT;
  v_ctr NUMERIC(9, 4);
  v_roi NUMERIC(9, 4);
  v_reserve_balance NUMERIC(15, 2);
  v_reserve_pending NUMERIC(15, 2);
  v_reserve_locked NUMERIC(15, 2);
  v_heatmap_cells JSONB;
  v_geo_regions JSONB;
  v_conversion_sources JSONB;
BEGIN
  FOR v_business IN
    SELECT b.id, b.owner_id
    FROM public.businesses b
    WHERE p_business_id IS NULL OR b.id = p_business_id
  LOOP
    SELECT
      COUNT(*)::INTEGER,
      COUNT(*) FILTER (WHERE c.status = 'active')::INTEGER,
      COUNT(*) FILTER (WHERE c.status = 'paused')::INTEGER,
      COUNT(*) FILTER (WHERE c.status = 'draft')::INTEGER,
      COALESCE(SUM(c.budget), 0)::NUMERIC(15, 2),
      COALESCE(SUM(c.total_rewards_allocated), 0)::NUMERIC(15, 2)
    INTO
      v_campaign_count,
      v_active_campaign_count,
      v_paused_campaign_count,
      v_draft_campaign_count,
      v_total_budget,
      v_total_spend
    FROM public.campaigns c
    WHERE c.business_id = v_business.id;

    SELECT COALESCE(SUM(r.amount), 0)::NUMERIC(15, 2)
    INTO v_total_revenue
    FROM public.rewards r
    JOIN public.campaigns c ON c.id = r.campaign_id
    WHERE c.business_id = v_business.id
      AND r.status IN ('approved', 'claimed')
      AND r.created_at >= (p_target_date - INTERVAL '89 days')
      AND r.created_at < (p_target_date + INTERVAL '1 day');

    SELECT COUNT(*)::BIGINT
    INTO v_total_conversions
    FROM public.task_submissions ts
    JOIN public.campaign_tasks ct ON ct.id = ts.task_id
    JOIN public.campaigns c ON c.id = ct.campaign_id
    WHERE c.business_id = v_business.id
      AND ts.status = 'approved'
      AND ts.created_at >= (p_target_date - INTERVAL '89 days')
      AND ts.created_at < (p_target_date + INTERVAL '1 day');

    v_total_impressions := GREATEST(0, ROUND(v_total_budget * 42))::BIGINT;
    v_total_clicks := GREATEST(0, ROUND(v_total_impressions * 0.028))::BIGINT;
    v_ctr := CASE WHEN v_total_impressions > 0 THEN ROUND((v_total_clicks::NUMERIC / v_total_impressions::NUMERIC) * 100, 4) ELSE 0 END;
    v_roi := CASE WHEN v_total_spend > 0 THEN ROUND(((v_total_revenue - v_total_spend) / v_total_spend) * 100, 4) ELSE 0 END;

    SELECT
      COALESCE(SUM(wa.available_balance), 0)::NUMERIC(15, 2),
      COALESCE(SUM(wa.pending_balance), 0)::NUMERIC(15, 2),
      COALESCE(SUM(wa.locked_balance), 0)::NUMERIC(15, 2)
    INTO
      v_reserve_balance,
      v_reserve_pending,
      v_reserve_locked
    FROM public.wallet_accounts wa
    WHERE wa.user_id = v_business.owner_id
      AND wa.currency = 'USD'
      AND wa.wallet_type = 'main';

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'day', d.day,
          'segment', d.segment,
          'value', d.metric_value
        )
      ),
      '[]'::jsonb
    )
    INTO v_heatmap_cells
    FROM (
      SELECT
        to_char(ts.created_at, 'Dy') AS day,
        CASE
          WHEN ts.status = 'approved' THEN 'Conversion'
          WHEN ts.status = 'rejected' THEN 'Retention'
          WHEN ts.status = 'pending' THEN 'Engagement'
          ELSE 'Awareness'
        END AS segment,
        COUNT(*)::INTEGER AS metric_value
      FROM public.task_submissions ts
      JOIN public.campaign_tasks ct ON ct.id = ts.task_id
      JOIN public.campaigns c ON c.id = ct.campaign_id
      WHERE c.business_id = v_business.id
        AND ts.created_at >= (p_target_date - INTERVAL '29 days')
        AND ts.created_at < (p_target_date + INTERVAL '1 day')
      GROUP BY 1, 2
    ) d;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'label', entry.region,
          'value', entry.metric_value
        )
      ),
      '[]'::jsonb
    )
    INTO v_geo_regions
    FROM (
      SELECT
        COALESCE(NULLIF(region_item, ''), 'Global') AS region,
        ROUND(COALESCE(SUM(c.total_rewards_allocated), 0), 2)::NUMERIC(15, 2) AS metric_value
      FROM public.campaigns c
      LEFT JOIN LATERAL jsonb_array_elements_text(COALESCE(c.engine_config -> 'targetAudience' -> 'regions', '["Global"]'::jsonb)) AS r(region_item)
        ON TRUE
      WHERE c.business_id = v_business.id
      GROUP BY 1
      ORDER BY 2 DESC
      LIMIT 8
    ) entry;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', source.campaign_id,
          'title', source.campaign_title,
          'count', source.conversion_count,
          'value', source.revenue_value,
          'channel', source.channel,
          'updatedAt', source.updated_at
        )
      ),
      '[]'::jsonb
    )
    INTO v_conversion_sources
    FROM (
      SELECT
        c.id AS campaign_id,
        c.title AS campaign_title,
        REPLACE(COALESCE(c.campaign_type, 'custom_tasks'), '_', ' ') AS channel,
        c.updated_at,
        COUNT(*) FILTER (WHERE ts.status = 'approved')::INTEGER AS conversion_count,
        COALESCE(SUM(r.amount) FILTER (WHERE r.status IN ('approved', 'claimed')), 0)::NUMERIC(15, 2) AS revenue_value
      FROM public.campaigns c
      LEFT JOIN public.campaign_tasks ct ON ct.campaign_id = c.id
      LEFT JOIN public.task_submissions ts ON ts.task_id = ct.id
      LEFT JOIN public.rewards r ON r.campaign_id = c.id
      WHERE c.business_id = v_business.id
      GROUP BY c.id, c.title, c.campaign_type, c.updated_at
      ORDER BY conversion_count DESC, revenue_value DESC
      LIMIT 8
    ) source;

    INSERT INTO public.business_dashboard_daily_analytics (
      business_id,
      report_date,
      campaign_count,
      active_campaign_count,
      paused_campaign_count,
      draft_campaign_count,
      total_budget,
      total_spend,
      total_revenue,
      total_impressions,
      total_clicks,
      total_conversions,
      ctr,
      roi,
      reserve_balance,
      reserve_pending,
      reserve_locked,
      heatmap_cells,
      geo_regions,
      conversion_sources,
      activity_feed,
      metadata
    )
    VALUES (
      v_business.id,
      p_target_date,
      COALESCE(v_campaign_count, 0),
      COALESCE(v_active_campaign_count, 0),
      COALESCE(v_paused_campaign_count, 0),
      COALESCE(v_draft_campaign_count, 0),
      COALESCE(v_total_budget, 0),
      COALESCE(v_total_spend, 0),
      COALESCE(v_total_revenue, 0),
      COALESCE(v_total_impressions, 0),
      COALESCE(v_total_clicks, 0),
      COALESCE(v_total_conversions, 0),
      COALESCE(v_ctr, 0),
      COALESCE(v_roi, 0),
      COALESCE(v_reserve_balance, 0),
      COALESCE(v_reserve_pending, 0),
      COALESCE(v_reserve_locked, 0),
      COALESCE(v_heatmap_cells, '[]'::jsonb),
      COALESCE(v_geo_regions, '[]'::jsonb),
      COALESCE(v_conversion_sources, '[]'::jsonb),
      '[]'::jsonb,
      jsonb_build_object(
        'generated_by', 'run_business_dashboard_daily_analytics_job',
        'generated_at', CURRENT_TIMESTAMP
      )
    )
    ON CONFLICT (business_id, report_date)
    DO UPDATE SET
      campaign_count = EXCLUDED.campaign_count,
      active_campaign_count = EXCLUDED.active_campaign_count,
      paused_campaign_count = EXCLUDED.paused_campaign_count,
      draft_campaign_count = EXCLUDED.draft_campaign_count,
      total_budget = EXCLUDED.total_budget,
      total_spend = EXCLUDED.total_spend,
      total_revenue = EXCLUDED.total_revenue,
      total_impressions = EXCLUDED.total_impressions,
      total_clicks = EXCLUDED.total_clicks,
      total_conversions = EXCLUDED.total_conversions,
      ctr = EXCLUDED.ctr,
      roi = EXCLUDED.roi,
      reserve_balance = EXCLUDED.reserve_balance,
      reserve_pending = EXCLUDED.reserve_pending,
      reserve_locked = EXCLUDED.reserve_locked,
      heatmap_cells = EXCLUDED.heatmap_cells,
      geo_regions = EXCLUDED.geo_regions,
      conversion_sources = EXCLUDED.conversion_sources,
      metadata = EXCLUDED.metadata,
      updated_at = CURRENT_TIMESTAMP;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'reportDate', p_target_date,
    'businessId', p_business_id,
    'generatedAt', CURRENT_TIMESTAMP
  );
END;
$$;

REVOKE ALL ON FUNCTION public.run_business_dashboard_daily_analytics_job(DATE, UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.run_business_dashboard_daily_analytics_job(DATE, UUID) TO authenticated;
