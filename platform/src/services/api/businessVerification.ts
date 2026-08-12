import { sendUserNotification } from '@/services/api/communications';
import { supabase } from '@/services/supabase/client';

export type BusinessOnboardingRequestStatus =
  | 'draft'
  | 'submitted'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'resubmission_requested'
  | 'withdrawn';

export type BusinessRequirementStatus = 'pending' | 'submitted' | 'approved' | 'rejected' | 'waived' | 'expired';

export interface BusinessVerificationRequirementTemplate {
  id: string;
  requirementKey: string;
  title: string;
  description: string;
  evidenceType: string;
  isRequired: boolean;
  sortOrder: number;
  status: 'active' | 'inactive' | 'archived';
  metadata: Record<string, unknown>;
  updatedAt: string;
}

export interface BusinessVerificationRule {
  id: string;
  ruleKey: string;
  title: string;
  description: string;
  status: 'active' | 'inactive' | 'archived';
  severity: 'low' | 'medium' | 'high' | 'critical';
  criteria: Record<string, unknown>;
  enforcement: Record<string, unknown>;
  metadata: Record<string, unknown>;
  updatedAt: string;
}

export interface BusinessOnboardingRequest {
  id: string;
  businessId: string;
  ownerId: string;
  status: BusinessOnboardingRequestStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  reviewerNotes: string | null;
  complianceSummary: Record<string, unknown>;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessRequirementSubmission {
  id: string;
  requestId: string;
  businessId: string;
  requirementKey: string;
  title: string;
  evidenceType: string;
  status: BusinessRequirementStatus;
  submittedPayload: Record<string, unknown>;
  submittedAt: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewerNotes: string | null;
  metadata: Record<string, unknown>;
  updatedAt: string;
}

export interface BusinessVerificationAuditEvent {
  id: string;
  requestId: string | null;
  businessId: string | null;
  actorUserId: string | null;
  actorRole: string | null;
  eventType: string;
  eventPayload: Record<string, unknown>;
  createdAt: string;
}

export interface MyBusinessOnboardingState {
  businessId: string | null;
  businessName: string;
  website: string;
  status: string;
  latestRequest: BusinessOnboardingRequest | null;
  requirements: BusinessRequirementSubmission[];
  auditEvents: BusinessVerificationAuditEvent[];
}

type BusinessRow = {
  id: string;
  owner_id: string;
  name: string;
  website: string | null;
  status: string | null;
  updated_at: string;
};

type RequestRow = {
  id: string;
  business_id: string;
  owner_id: string;
  status: BusinessOnboardingRequestStatus;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  reviewer_notes: string | null;
  compliance_summary: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

type RequirementTemplateRow = {
  id: string;
  requirement_key: string;
  title: string;
  description: string;
  evidence_type: string;
  is_required: boolean;
  sort_order: number;
  status: 'active' | 'inactive' | 'archived';
  metadata: Record<string, unknown> | null;
  updated_at: string;
};

type RequirementSubmissionRow = {
  id: string;
  request_id: string;
  business_id: string;
  requirement_key: string;
  title: string;
  evidence_type: string;
  status: BusinessRequirementStatus;
  submitted_payload: Record<string, unknown> | null;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  reviewer_notes: string | null;
  metadata: Record<string, unknown> | null;
  updated_at: string;
};

type RuleRow = {
  id: string;
  rule_key: string;
  title: string;
  description: string;
  status: 'active' | 'inactive' | 'archived';
  severity: 'low' | 'medium' | 'high' | 'critical';
  criteria: Record<string, unknown> | null;
  enforcement: Record<string, unknown> | null;
  metadata: Record<string, unknown> | null;
  updated_at: string;
};

type AuditRow = {
  id: string;
  request_id: string | null;
  business_id: string | null;
  actor_user_id: string | null;
  actor_role: string | null;
  event_type: string;
  event_payload: Record<string, unknown> | null;
  created_at: string;
};

function mapRequest(row: RequestRow): BusinessOnboardingRequest {
  return {
    id: row.id,
    businessId: row.business_id,
    ownerId: row.owner_id,
    status: row.status,
    submittedAt: row.submitted_at,
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
    reviewerNotes: row.reviewer_notes,
    complianceSummary: row.compliance_summary ?? {},
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRequirement(row: RequirementSubmissionRow): BusinessRequirementSubmission {
  return {
    id: row.id,
    requestId: row.request_id,
    businessId: row.business_id,
    requirementKey: row.requirement_key,
    title: row.title,
    evidenceType: row.evidence_type,
    status: row.status,
    submittedPayload: row.submitted_payload ?? {},
    submittedAt: row.submitted_at,
    reviewedBy: row.reviewed_by,
    reviewedAt: row.reviewed_at,
    reviewerNotes: row.reviewer_notes,
    metadata: row.metadata ?? {},
    updatedAt: row.updated_at,
  };
}

function mapAudit(row: AuditRow): BusinessVerificationAuditEvent {
  return {
    id: row.id,
    requestId: row.request_id,
    businessId: row.business_id,
    actorUserId: row.actor_user_id,
    actorRole: row.actor_role,
    eventType: row.event_type,
    eventPayload: row.event_payload ?? {},
    createdAt: row.created_at,
  };
}

async function getCurrentUserId(): Promise<string> {
  const { data } = await supabase.auth.getUser();
  const id = data.user?.id;
  if (!id) throw new Error('You must be signed in to continue.');
  return id;
}

async function getProfileRole(userId: string): Promise<string> {
  const { data, error } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle<{ role: string | null }>();
  if (error) throw error;
  return data?.role ?? 'registered_user';
}

async function writeAuditEvent(input: {
  requestId: string | null;
  businessId: string | null;
  actorUserId: string;
  actorRole: string;
  eventType: string;
  eventPayload?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await supabase.from('business_verification_audit_logs').insert({
    request_id: input.requestId,
    business_id: input.businessId,
    actor_user_id: input.actorUserId,
    actor_role: input.actorRole,
    event_type: input.eventType,
    event_payload: input.eventPayload ?? {},
  });

  if (error) throw error;
}

async function findOrCreateBusinessForOwner(input: {
  ownerId: string;
  businessName: string;
  website: string;
}): Promise<BusinessRow> {
  const existing = await supabase
    .from('businesses')
    .select('id,owner_id,name,website,status,updated_at')
    .eq('owner_id', input.ownerId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<BusinessRow>();

  if (existing.error) throw existing.error;

  if (existing.data) {
    const update = await supabase
      .from('businesses')
      .update({
        name: input.businessName,
        website: input.website || null,
        status: 'pending_verification',
        updated_at: new Date().toISOString(),
      })
      .eq('id', existing.data.id)
      .select('id,owner_id,name,website,status,updated_at')
      .single<BusinessRow>();

    if (update.error || !update.data) throw update.error ?? new Error('Unable to update business profile.');
    return update.data;
  }

  const created = await supabase
    .from('businesses')
    .insert({
      owner_id: input.ownerId,
      name: input.businessName,
      website: input.website || null,
      status: 'pending_verification',
    })
    .select('id,owner_id,name,website,status,updated_at')
    .single<BusinessRow>();

  if (created.error || !created.data) throw created.error ?? new Error('Unable to create business profile.');
  return created.data;
}

export async function listBusinessVerificationRequirementTemplates(): Promise<BusinessVerificationRequirementTemplate[]> {
  const { data, error } = await supabase
    .from('business_verification_requirement_templates')
    .select('id,requirement_key,title,description,evidence_type,is_required,sort_order,status,metadata,updated_at')
    .order('sort_order', { ascending: true })
    .order('requirement_key', { ascending: true })
    .returns<RequirementTemplateRow[]>();

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    requirementKey: row.requirement_key,
    title: row.title,
    description: row.description,
    evidenceType: row.evidence_type,
    isRequired: row.is_required,
    sortOrder: row.sort_order,
    status: row.status,
    metadata: row.metadata ?? {},
    updatedAt: row.updated_at,
  }));
}

export async function upsertBusinessVerificationRequirementTemplate(input: {
  requirementKey: string;
  title: string;
  description: string;
  evidenceType: string;
  isRequired: boolean;
  sortOrder: number;
  status: 'active' | 'inactive' | 'archived';
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await supabase.from('business_verification_requirement_templates').upsert(
    {
      requirement_key: input.requirementKey,
      title: input.title,
      description: input.description,
      evidence_type: input.evidenceType,
      is_required: input.isRequired,
      sort_order: input.sortOrder,
      status: input.status,
      metadata: input.metadata ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'requirement_key' },
  );

  if (error) throw error;
}

export async function listBusinessVerificationRules(): Promise<BusinessVerificationRule[]> {
  const { data, error } = await supabase
    .from('business_verification_rules')
    .select('id,rule_key,title,description,status,severity,criteria,enforcement,metadata,updated_at')
    .order('rule_key', { ascending: true })
    .returns<RuleRow[]>();

  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    ruleKey: row.rule_key,
    title: row.title,
    description: row.description,
    status: row.status,
    severity: row.severity,
    criteria: row.criteria ?? {},
    enforcement: row.enforcement ?? {},
    metadata: row.metadata ?? {},
    updatedAt: row.updated_at,
  }));
}

export async function upsertBusinessVerificationRule(input: {
  ruleKey: string;
  title: string;
  description: string;
  status: 'active' | 'inactive' | 'archived';
  severity: 'low' | 'medium' | 'high' | 'critical';
  criteria: Record<string, unknown>;
  enforcement: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await supabase.from('business_verification_rules').upsert(
    {
      rule_key: input.ruleKey,
      title: input.title,
      description: input.description,
      status: input.status,
      severity: input.severity,
      criteria: input.criteria,
      enforcement: input.enforcement,
      metadata: input.metadata ?? {},
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'rule_key' },
  );

  if (error) throw error;
}

export async function submitBusinessOnboardingRequest(input: {
  businessName: string;
  website: string;
  contactEmail: string;
  complianceAttestation: boolean;
  requirementValues?: Record<string, string>;
}): Promise<{ request: BusinessOnboardingRequest; requirements: BusinessRequirementSubmission[] }> {
  const ownerId = await getCurrentUserId();
  const actorRole = await getProfileRole(ownerId);

  if (!input.businessName.trim()) {
    throw new Error('Business name is required.');
  }

  const business = await findOrCreateBusinessForOwner({
    ownerId,
    businessName: input.businessName.trim(),
    website: input.website.trim(),
  });

  const existingRequest = await supabase
    .from('business_onboarding_requests')
    .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
    .eq('business_id', business.id)
    .in('status', ['draft', 'submitted', 'in_review', 'resubmission_requested'])
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<RequestRow>();

  if (existingRequest.error) throw existingRequest.error;

  const nowIso = new Date().toISOString();

  const requestWrite = existingRequest.data
    ? await supabase
        .from('business_onboarding_requests')
        .update({
          status: 'submitted',
          submitted_at: nowIso,
          reviewed_at: null,
          reviewed_by: null,
          reviewer_notes: null,
          compliance_summary: {
            contactEmail: input.contactEmail.trim(),
            attested: input.complianceAttestation,
          },
          metadata: {
            source: 'advertiser_dashboard',
            resubmittedAt: nowIso,
          },
          updated_at: nowIso,
        })
        .eq('id', existingRequest.data.id)
        .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
        .single<RequestRow>()
    : await supabase
        .from('business_onboarding_requests')
        .insert({
          business_id: business.id,
          owner_id: ownerId,
          status: 'submitted',
          submitted_at: nowIso,
          compliance_summary: {
            contactEmail: input.contactEmail.trim(),
            attested: input.complianceAttestation,
          },
          metadata: {
            source: 'advertiser_dashboard',
            createdAt: nowIso,
          },
        })
        .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
        .single<RequestRow>();

  if (requestWrite.error || !requestWrite.data) {
    throw requestWrite.error ?? new Error('Unable to save business onboarding request.');
  }

  const requestRow = requestWrite.data;

  const templates = await listBusinessVerificationRequirementTemplates();
  const activeTemplates = templates.filter((item) => item.status === 'active');

  const keyPayloadMap: Record<string, unknown> = {
    legal_business_name: input.businessName.trim(),
    website_ownership: input.website.trim(),
    business_contact_email: input.contactEmail.trim(),
    compliance_attestation: input.complianceAttestation,
    ...(input.requirementValues ?? {}),
  };

  const submissionRows = activeTemplates.map((template) => {
    const payloadValue = keyPayloadMap[template.requirementKey];
    const hasSubmission = payloadValue !== undefined && payloadValue !== null && String(payloadValue).length > 0;

    return {
      request_id: requestRow.id,
      business_id: business.id,
      requirement_key: template.requirementKey,
      title: template.title,
      evidence_type: template.evidenceType,
      status: hasSubmission ? 'submitted' : 'pending',
      submitted_payload: hasSubmission ? { value: payloadValue } : {},
      submitted_at: hasSubmission ? nowIso : null,
      reviewed_by: null,
      reviewed_at: null,
      reviewer_notes: null,
      metadata: {
        templateVersionUpdatedAt: template.updatedAt,
      },
      updated_at: nowIso,
    };
  });

  if (submissionRows.length > 0) {
    const submissionUpsert = await supabase
      .from('business_onboarding_requirement_submissions')
      .upsert(submissionRows, { onConflict: 'request_id,requirement_key' });

    if (submissionUpsert.error) throw submissionUpsert.error;
  }

  const requirementsLoad = await supabase
    .from('business_onboarding_requirement_submissions')
    .select('id,request_id,business_id,requirement_key,title,evidence_type,status,submitted_payload,submitted_at,reviewed_by,reviewed_at,reviewer_notes,metadata,updated_at')
    .eq('request_id', requestRow.id)
    .order('updated_at', { ascending: false })
    .returns<RequirementSubmissionRow[]>();

  if (requirementsLoad.error) throw requirementsLoad.error;

  await writeAuditEvent({
    requestId: requestRow.id,
    businessId: business.id,
    actorUserId: ownerId,
    actorRole,
    eventType: existingRequest.data ? 'business_onboarding_resubmitted' : 'business_onboarding_submitted',
    eventPayload: {
      businessName: input.businessName.trim(),
      website: input.website.trim(),
      contactEmail: input.contactEmail.trim(),
      attested: input.complianceAttestation,
    },
  });

  return {
    request: mapRequest(requestRow),
    requirements: (requirementsLoad.data ?? []).map(mapRequirement),
  };
}

export async function listBusinessOnboardingRequests(input?: {
  status?: BusinessOnboardingRequestStatus | 'all';
  limit?: number;
}): Promise<Array<BusinessOnboardingRequest & { businessName: string; ownerEmail: string }>> {
  const limit = Math.max(1, Math.min(300, input?.limit ?? 120));

  const query = supabase
    .from('business_onboarding_requests')
    .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
    .order('updated_at', { ascending: false })
    .limit(limit);

  const { data, error } = input?.status && input.status !== 'all' ? await query.eq('status', input.status) : await query;
  if (error) throw error;

  const requests = (data ?? []) as RequestRow[];
  if (requests.length === 0) return [];

  const businessIds = [...new Set(requests.map((row) => row.business_id))];
  const ownerIds = [...new Set(requests.map((row) => row.owner_id))];

  const [businesses, owners] = await Promise.all([
    supabase.from('businesses').select('id,name').in('id', businessIds).returns<Array<{ id: string; name: string }>>(),
    supabase.from('profiles').select('id,email').in('id', ownerIds).returns<Array<{ id: string; email: string | null }>>(),
  ]);

  if (businesses.error) throw businesses.error;
  if (owners.error) throw owners.error;

  const businessMap = new Map((businesses.data ?? []).map((row) => [row.id, row.name]));
  const ownerMap = new Map((owners.data ?? []).map((row) => [row.id, row.email ?? '']));

  return requests.map((row) => ({
    ...mapRequest(row),
    businessName: businessMap.get(row.business_id) ?? 'Unknown business',
    ownerEmail: ownerMap.get(row.owner_id) ?? '',
  }));
}

export async function listBusinessOnboardingRequirementSubmissions(requestId: string): Promise<BusinessRequirementSubmission[]> {
  const { data, error } = await supabase
    .from('business_onboarding_requirement_submissions')
    .select('id,request_id,business_id,requirement_key,title,evidence_type,status,submitted_payload,submitted_at,reviewed_by,reviewed_at,reviewer_notes,metadata,updated_at')
    .eq('request_id', requestId)
    .order('requirement_key', { ascending: true })
    .returns<RequirementSubmissionRow[]>();

  if (error) throw error;
  return (data ?? []).map(mapRequirement);
}

export async function listBusinessVerificationAuditEvents(requestId: string): Promise<BusinessVerificationAuditEvent[]> {
  const { data, error } = await supabase
    .from('business_verification_audit_logs')
    .select('id,request_id,business_id,actor_user_id,actor_role,event_type,event_payload,created_at')
    .eq('request_id', requestId)
    .order('created_at', { ascending: false })
    .returns<AuditRow[]>();

  if (error) throw error;
  return (data ?? []).map(mapAudit);
}

export async function getMyBusinessOnboardingState(): Promise<MyBusinessOnboardingState> {
  const userId = await getCurrentUserId();

  const businessQuery = await supabase
    .from('businesses')
    .select('id,owner_id,name,website,status,updated_at')
    .eq('owner_id', userId)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<BusinessRow>();

  if (businessQuery.error) throw businessQuery.error;

  const business = businessQuery.data;

  if (!business) {
    return {
      businessId: null,
      businessName: '',
      website: '',
      status: 'unregistered',
      latestRequest: null,
      requirements: [],
      auditEvents: [],
    };
  }

  const requestQuery = await supabase
    .from('business_onboarding_requests')
    .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
    .eq('business_id', business.id)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle<RequestRow>();

  if (requestQuery.error) throw requestQuery.error;

  const latestRequest = requestQuery.data ? mapRequest(requestQuery.data) : null;

  const [requirements, auditEvents] = latestRequest
    ? await Promise.all([
        listBusinessOnboardingRequirementSubmissions(latestRequest.id),
        listBusinessVerificationAuditEvents(latestRequest.id),
      ])
    : [[], []];

  return {
    businessId: business.id,
    businessName: business.name,
    website: business.website ?? '',
    status: business.status ?? 'unknown',
    latestRequest,
    requirements,
    auditEvents,
  };
}

export async function reviewBusinessOnboardingRequest(input: {
  requestId: string;
  action: 'approve' | 'reject' | 'request_resubmission';
  reviewerId: string;
  reviewerNotes?: string;
  requirementDecisions?: Array<{
    requirementId: string;
    status: 'approved' | 'rejected' | 'waived';
    reviewerNotes?: string;
  }>;
}): Promise<BusinessOnboardingRequest> {
  const actorRole = await getProfileRole(input.reviewerId);

  const requestLoad = await supabase
    .from('business_onboarding_requests')
    .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
    .eq('id', input.requestId)
    .single<RequestRow>();

  if (requestLoad.error || !requestLoad.data) {
    throw requestLoad.error ?? new Error('Onboarding request was not found.');
  }

  const request = requestLoad.data;

  if (input.requirementDecisions && input.requirementDecisions.length > 0) {
    for (const decision of input.requirementDecisions) {
      const update = await supabase
        .from('business_onboarding_requirement_submissions')
        .update({
          status: decision.status,
          reviewed_by: input.reviewerId,
          reviewed_at: new Date().toISOString(),
          reviewer_notes: decision.reviewerNotes ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq('id', decision.requirementId)
        .eq('request_id', request.id);

      if (update.error) throw update.error;
    }
  }

  const nextStatus: BusinessOnboardingRequestStatus =
    input.action === 'approve'
      ? 'approved'
      : input.action === 'reject'
        ? 'rejected'
        : 'resubmission_requested';

  const requestUpdate = await supabase
    .from('business_onboarding_requests')
    .update({
      status: nextStatus,
      reviewed_at: new Date().toISOString(),
      reviewed_by: input.reviewerId,
      reviewer_notes: input.reviewerNotes ?? null,
      metadata: {
        ...(request.metadata ?? {}),
        lastReviewAction: input.action,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', request.id)
    .select('id,business_id,owner_id,status,submitted_at,reviewed_at,reviewed_by,reviewer_notes,compliance_summary,metadata,created_at,updated_at')
    .single<RequestRow>();

  if (requestUpdate.error || !requestUpdate.data) {
    throw requestUpdate.error ?? new Error('Unable to persist onboarding review action.');
  }

  const businessStatus =
    input.action === 'approve'
      ? 'verified'
      : input.action === 'request_resubmission'
        ? 'pending_verification'
        : 'rejected';

  const businessUpdate = await supabase
    .from('businesses')
    .update({ status: businessStatus, updated_at: new Date().toISOString() })
    .eq('id', request.business_id);

  if (businessUpdate.error) throw businessUpdate.error;

  await writeAuditEvent({
    requestId: request.id,
    businessId: request.business_id,
    actorUserId: input.reviewerId,
    actorRole,
    eventType:
      input.action === 'approve'
        ? 'business_onboarding_approved'
        : input.action === 'reject'
          ? 'business_onboarding_rejected'
          : 'business_onboarding_resubmission_requested',
    eventPayload: {
      reviewerNotes: input.reviewerNotes ?? null,
      requirementDecisionCount: input.requirementDecisions?.length ?? 0,
    },
  });

  await sendUserNotification(request.owner_id, {
    title: 'Business verification review update',
    message:
      input.action === 'approve'
        ? 'Your business has been verified and approved.'
        : input.action === 'reject'
          ? 'Your business verification request was rejected. Please review notes and resubmit.'
          : 'Your business verification request requires additional information.',
    type: input.action === 'approve' ? 'success' : 'warning',
    category: 'transactional',
    metadata: {
      requestId: request.id,
      action: input.action,
      reviewerNotes: input.reviewerNotes ?? null,
    },
  });

  return mapRequest(requestUpdate.data);
}
