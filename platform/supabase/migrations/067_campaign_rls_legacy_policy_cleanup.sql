-- 067_campaign_rls_legacy_policy_cleanup.sql
-- Removes redundant legacy SELECT policies now superseded by scoped policies from migration 066.

DROP POLICY IF EXISTS businesses_select_own_or_admin ON public.businesses;
DROP POLICY IF EXISTS campaigns_select_owner_or_manager ON public.campaigns;
DROP POLICY IF EXISTS campaign_tasks_select_owner_or_manager ON public.campaign_tasks;