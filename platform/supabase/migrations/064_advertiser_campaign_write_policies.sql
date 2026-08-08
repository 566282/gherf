-- 064_advertiser_campaign_write_policies.sql
-- Allows advertiser role to create and update campaigns for businesses they own.

-- Campaign INSERT: advertiser can create a campaign where business_id matches a
-- business they own (owner_id = auth.uid()) or their own profile id.
DROP POLICY IF EXISTS campaigns_insert_advertiser ON public.campaigns;
CREATE POLICY campaigns_insert_advertiser ON public.campaigns
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'advertiser'
    )
    AND (
      business_id::text = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.businesses
        WHERE id = campaigns.business_id
          AND owner_id = auth.uid()
      )
    )
  );

-- Campaign UPDATE: advertiser can update campaigns they created (via their business).
DROP POLICY IF EXISTS campaigns_update_advertiser ON public.campaigns;
CREATE POLICY campaigns_update_advertiser ON public.campaigns
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'advertiser'
    )
    AND (
      business_id::text = auth.uid()::text
      OR EXISTS (
        SELECT 1
        FROM public.businesses
        WHERE id = campaigns.business_id
          AND owner_id = auth.uid()
      )
    )
  );

-- Campaign tasks INSERT: advertiser can create tasks for their own campaigns.
DROP POLICY IF EXISTS campaign_tasks_insert_advertiser ON public.campaign_tasks;
CREATE POLICY campaign_tasks_insert_advertiser ON public.campaign_tasks
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'advertiser'
    )
    AND EXISTS (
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
  );

-- Campaign tasks UPDATE: advertiser can update tasks for their own campaigns.
DROP POLICY IF EXISTS campaign_tasks_update_advertiser ON public.campaign_tasks;
CREATE POLICY campaign_tasks_update_advertiser ON public.campaign_tasks
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role = 'advertiser'
    )
    AND EXISTS (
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
  );
