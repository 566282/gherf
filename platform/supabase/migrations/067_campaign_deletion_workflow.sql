-- 067_campaign_deletion_workflow.sql
-- Adds delete policy so advertisers can only permanently delete campaigns
-- after an admin has approved a deletion request in the workflow metadata.

DROP POLICY IF EXISTS campaigns_delete_advertiser_approved ON public.campaigns;
CREATE POLICY campaigns_delete_advertiser_approved ON public.campaigns
  FOR DELETE USING (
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
    AND COALESCE((campaigns.engine_config -> 'deletionWorkflow' ->> 'approved')::boolean, false)
  );

DROP POLICY IF EXISTS campaigns_delete_admin ON public.campaigns;
CREATE POLICY campaigns_delete_admin ON public.campaigns
  FOR DELETE USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.profiles
      WHERE id = auth.uid()
        AND role IN ('super_admin', 'campaign_manager')
    )
  );