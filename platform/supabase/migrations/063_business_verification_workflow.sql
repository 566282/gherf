-- 063_business_verification_workflow.sql
-- Advertiser business onboarding submissions, admin verification queue, compliance requirements, and audit trail.

-- Requirement templates configured by admins and used to generate per-request checklist rows.
CREATE TABLE IF NOT EXISTS public.business_verification_requirement_templates (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  requirement_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  evidence_type TEXT NOT NULL DEFAULT 'text',
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 100,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Rule definitions for business verification compliance (separate from task compliance policies).
CREATE TABLE IF NOT EXISTS public.business_verification_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  rule_key TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'archived')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  criteria JSONB NOT NULL DEFAULT '{}'::jsonb,
  enforcement JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Business onboarding request lifecycle.
CREATE TABLE IF NOT EXISTS public.business_onboarding_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('draft', 'submitted', 'in_review', 'approved', 'rejected', 'resubmission_requested', 'withdrawn')),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewer_notes TEXT,
  compliance_summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Requirement checklist submissions tied to a request.
CREATE TABLE IF NOT EXISTS public.business_onboarding_requirement_submissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID NOT NULL REFERENCES public.business_onboarding_requests(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  requirement_key TEXT NOT NULL,
  title TEXT NOT NULL,
  evidence_type TEXT NOT NULL DEFAULT 'text',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'submitted', 'approved', 'rejected', 'waived', 'expired')),
  submitted_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  reviewer_notes TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (request_id, requirement_key)
);

-- Immutable audit events for request + review actions.
CREATE TABLE IF NOT EXISTS public.business_verification_audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  request_id UUID REFERENCES public.business_onboarding_requests(id) ON DELETE SET NULL,
  business_id UUID REFERENCES public.businesses(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  event_type TEXT NOT NULL,
  event_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_business_onboarding_requests_business_status ON public.business_onboarding_requests(business_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_onboarding_requests_owner_status ON public.business_onboarding_requests(owner_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_requirement_submissions_request_status ON public.business_onboarding_requirement_submissions(request_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_verification_audit_logs_request_created ON public.business_verification_audit_logs(request_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_business_verification_audit_logs_business_created ON public.business_verification_audit_logs(business_id, created_at DESC);

DROP TRIGGER IF EXISTS business_verification_requirement_templates_updated_at ON public.business_verification_requirement_templates;
CREATE TRIGGER business_verification_requirement_templates_updated_at
  BEFORE UPDATE ON public.business_verification_requirement_templates
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS business_verification_rules_updated_at ON public.business_verification_rules;
CREATE TRIGGER business_verification_rules_updated_at
  BEFORE UPDATE ON public.business_verification_rules
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS business_onboarding_requests_updated_at ON public.business_onboarding_requests;
CREATE TRIGGER business_onboarding_requests_updated_at
  BEFORE UPDATE ON public.business_onboarding_requests
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

DROP TRIGGER IF EXISTS business_onboarding_requirement_submissions_updated_at ON public.business_onboarding_requirement_submissions;
CREATE TRIGGER business_onboarding_requirement_submissions_updated_at
  BEFORE UPDATE ON public.business_onboarding_requirement_submissions
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE public.business_verification_requirement_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_verification_requirement_templates FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_verification_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_verification_rules FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_onboarding_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_onboarding_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_onboarding_requirement_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_onboarding_requirement_submissions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.business_verification_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_verification_audit_logs FORCE ROW LEVEL SECURITY;

-- Templates and rules: authenticated read, admin/campaign-manager write.
DROP POLICY IF EXISTS business_verification_requirement_templates_read_authenticated ON public.business_verification_requirement_templates;
CREATE POLICY business_verification_requirement_templates_read_authenticated ON public.business_verification_requirement_templates
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS business_verification_requirement_templates_manage_admin ON public.business_verification_requirement_templates;
CREATE POLICY business_verification_requirement_templates_manage_admin ON public.business_verification_requirement_templates
  FOR ALL USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

DROP POLICY IF EXISTS business_verification_rules_read_authenticated ON public.business_verification_rules;
CREATE POLICY business_verification_rules_read_authenticated ON public.business_verification_rules
  FOR SELECT USING (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS business_verification_rules_manage_admin ON public.business_verification_rules;
CREATE POLICY business_verification_rules_manage_admin ON public.business_verification_rules
  FOR ALL USING (
    public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  )
  WITH CHECK (
    public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

-- Request access: owner and admins can read; owner can create; owner/admin can update.
DROP POLICY IF EXISTS business_onboarding_requests_read_owner_admin ON public.business_onboarding_requests;
CREATE POLICY business_onboarding_requests_read_owner_admin ON public.business_onboarding_requests
  FOR SELECT USING (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

DROP POLICY IF EXISTS business_onboarding_requests_insert_owner_admin ON public.business_onboarding_requests;
CREATE POLICY business_onboarding_requests_insert_owner_admin ON public.business_onboarding_requests
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

DROP POLICY IF EXISTS business_onboarding_requests_update_owner_admin ON public.business_onboarding_requests;
CREATE POLICY business_onboarding_requests_update_owner_admin ON public.business_onboarding_requests
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

-- Requirement submission access mirrors request owner/admin access.
DROP POLICY IF EXISTS business_requirement_submissions_read_owner_admin ON public.business_onboarding_requirement_submissions;
CREATE POLICY business_requirement_submissions_read_owner_admin ON public.business_onboarding_requirement_submissions
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.business_onboarding_requests r
      WHERE r.id = business_onboarding_requirement_submissions.request_id
        AND (r.owner_id = auth.uid() OR public.is_super_admin(auth.uid()) OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager')
        ))
    )
  );

DROP POLICY IF EXISTS business_requirement_submissions_insert_owner_admin ON public.business_onboarding_requirement_submissions;
CREATE POLICY business_requirement_submissions_insert_owner_admin ON public.business_onboarding_requirement_submissions
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.business_onboarding_requests r
      WHERE r.id = business_onboarding_requirement_submissions.request_id
        AND (r.owner_id = auth.uid() OR public.is_super_admin(auth.uid()) OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager')
        ))
    )
  );

DROP POLICY IF EXISTS business_requirement_submissions_update_owner_admin ON public.business_onboarding_requirement_submissions;
CREATE POLICY business_requirement_submissions_update_owner_admin ON public.business_onboarding_requirement_submissions
  FOR UPDATE USING (
    EXISTS (
      SELECT 1
      FROM public.business_onboarding_requests r
      WHERE r.id = business_onboarding_requirement_submissions.request_id
        AND (r.owner_id = auth.uid() OR public.is_super_admin(auth.uid()) OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager')
        ))
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.business_onboarding_requests r
      WHERE r.id = business_onboarding_requirement_submissions.request_id
        AND (r.owner_id = auth.uid() OR public.is_super_admin(auth.uid()) OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager')
        ))
    )
  );

-- Audit logs are visible to owners/admin; insert by owners/admin.
DROP POLICY IF EXISTS business_verification_audit_logs_read_owner_admin ON public.business_verification_audit_logs;
CREATE POLICY business_verification_audit_logs_read_owner_admin ON public.business_verification_audit_logs
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.business_onboarding_requests r
      WHERE r.id = business_verification_audit_logs.request_id
        AND (r.owner_id = auth.uid() OR public.is_super_admin(auth.uid()) OR EXISTS (
          SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager')
        ))
    )
  );

DROP POLICY IF EXISTS business_verification_audit_logs_insert_owner_admin ON public.business_verification_audit_logs;
CREATE POLICY business_verification_audit_logs_insert_owner_admin ON public.business_verification_audit_logs
  FOR INSERT WITH CHECK (
    actor_user_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

-- Update businesses write policy to allow advertiser owner self-service onboarding.
DROP POLICY IF EXISTS businesses_manage_admin ON public.businesses;
CREATE POLICY businesses_manage_admin ON public.businesses
  FOR INSERT WITH CHECK (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

DROP POLICY IF EXISTS businesses_update_admin ON public.businesses;
CREATE POLICY businesses_update_admin ON public.businesses
  FOR UPDATE USING (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  )
  WITH CHECK (
    owner_id = auth.uid()
    OR public.is_super_admin(auth.uid())
    OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = auth.uid() AND p.role IN ('super_admin', 'campaign_manager'))
  );

-- Seed default checklist templates.
INSERT INTO public.business_verification_requirement_templates (requirement_key, title, description, evidence_type, is_required, sort_order, status, metadata)
VALUES
  ('legal_business_name', 'Legal business name', 'Registered legal entity name must match onboarding profile.', 'text', TRUE, 10, 'active', jsonb_build_object('source', '063_business_verification_workflow')),
  ('website_ownership', 'Website ownership proof', 'Provide verifiable website URL and ownership contact evidence.', 'url', TRUE, 20, 'active', jsonb_build_object('source', '063_business_verification_workflow')),
  ('business_contact_email', 'Business contact email', 'Operational contact email for verification and compliance notices.', 'email', TRUE, 30, 'active', jsonb_build_object('source', '063_business_verification_workflow')),
  ('compliance_attestation', 'Compliance attestation', 'Confirm advertiser agrees to platform compliance requirements and audit readiness.', 'checkbox', TRUE, 40, 'active', jsonb_build_object('source', '063_business_verification_workflow'))
ON CONFLICT (requirement_key) DO UPDATE
SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  evidence_type = EXCLUDED.evidence_type,
  is_required = EXCLUDED.is_required,
  sort_order = EXCLUDED.sort_order,
  status = EXCLUDED.status,
  metadata = COALESCE(public.business_verification_requirement_templates.metadata, '{}'::jsonb) || EXCLUDED.metadata,
  updated_at = CURRENT_TIMESTAMP;

-- Seed baseline verification rules.
INSERT INTO public.business_verification_rules (rule_key, title, description, status, severity, criteria, enforcement, metadata)
VALUES
  (
    'required_fields_present',
    'Required fields present',
    'Legal name, website, and contact email are required before approval.',
    'active',
    'high',
    jsonb_build_object('requiredKeys', jsonb_build_array('legal_business_name', 'website_ownership', 'business_contact_email')),
    jsonb_build_object('onFail', 'request_resubmission', 'message', 'Missing required verification fields.'),
    jsonb_build_object('source', '063_business_verification_workflow')
  ),
  (
    'compliance_attestation_required',
    'Compliance attestation required',
    'Advertiser must attest to compliance requirements before approval.',
    'active',
    'critical',
    jsonb_build_object('requirementKey', 'compliance_attestation', 'acceptedValue', true),
    jsonb_build_object('onFail', 'reject', 'message', 'Compliance attestation not accepted.'),
    jsonb_build_object('source', '063_business_verification_workflow')
  )
ON CONFLICT (rule_key) DO UPDATE
SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  status = EXCLUDED.status,
  severity = EXCLUDED.severity,
  criteria = EXCLUDED.criteria,
  enforcement = EXCLUDED.enforcement,
  metadata = COALESCE(public.business_verification_rules.metadata, '{}'::jsonb) || EXCLUDED.metadata,
  updated_at = CURRENT_TIMESTAMP;
