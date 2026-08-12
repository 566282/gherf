-- 066_campaign_read_scope_policies.sql
-- Tightens SELECT scope for businesses, campaigns, and campaign_tasks.

DROP POLICY IF EXISTS businesses_select_authenticated ON public.businesses;
CREATE POLICY businesses_select_scoped ON public.businesses
  FOR SELECT USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
    )
    OR owner_id = auth.uid()
    OR id::text = auth.uid()::text
  );

DROP POLICY IF EXISTS campaigns_select_authenticated ON public.campaigns;
CREATE POLICY campaigns_select_scoped ON public.campaigns
  FOR SELECT USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
    )
    OR business_id::text = auth.uid()::text
    OR EXISTS (
      SELECT 1
      FROM public.businesses b
      WHERE b.id = campaigns.business_id
        AND b.owner_id = auth.uid()
    )
    OR status IN ('scheduled', 'active')
  );

DROP POLICY IF EXISTS campaign_tasks_select_authenticated ON public.campaign_tasks;
CREATE POLICY campaign_tasks_select_scoped ON public.campaign_tasks
  FOR SELECT USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('super_admin', 'campaign_manager', 'moderator')
    )
    OR EXISTS (
      SELECT 1
      FROM public.campaigns c
      WHERE c.id = campaign_tasks.campaign_id
        AND (
          c.business_id::text = auth.uid()::text
          OR EXISTS (
            SELECT 1
            FROM public.businesses b
            WHERE b.id = c.business_id
              AND b.owner_id = auth.uid()
          )
        )
    )
    OR EXISTS (
      SELECT 1
      FROM public.campaigns c
      WHERE c.id = campaign_tasks.campaign_id
        AND c.status IN ('scheduled', 'active')
        AND campaign_tasks.status = 'active'
    )
  );
