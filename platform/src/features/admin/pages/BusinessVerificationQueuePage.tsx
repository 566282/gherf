import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/app/providers/AuthProvider';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  listBusinessOnboardingRequests,
  listBusinessOnboardingRequirementSubmissions,
  listBusinessVerificationAuditEvents,
  listBusinessVerificationRequirementTemplates,
  listBusinessVerificationRules,
  reviewBusinessOnboardingRequest,
  upsertBusinessVerificationRequirementTemplate,
  upsertBusinessVerificationRule,
  type BusinessOnboardingRequest,
  type BusinessOnboardingRequestStatus,
  type BusinessRequirementSubmission,
  type BusinessVerificationAuditEvent,
  type BusinessVerificationRequirementTemplate,
  type BusinessVerificationRule,
} from '@/services/api/businessVerification';

type QueueRequest = BusinessOnboardingRequest & { businessName: string; ownerEmail: string };

function parseJsonObject(value: string): Record<string, unknown> {
  if (!value.trim()) return {};
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    return {};
  }
  return {};
}

function toJsonText(value: unknown): string {
  return JSON.stringify(value ?? {}, null, 2);
}

export function BusinessVerificationQueuePage(): JSX.Element {
  const { profile } = useAuth();
  const [queue, setQueue] = useState<QueueRequest[]>([]);
  const [selectedRequestId, setSelectedRequestId] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<BusinessOnboardingRequestStatus | 'all'>('submitted');
  const [requirements, setRequirements] = useState<BusinessRequirementSubmission[]>([]);
  const [auditEvents, setAuditEvents] = useState<BusinessVerificationAuditEvent[]>([]);
  const [requirementDecisionById, setRequirementDecisionById] = useState<Record<string, 'approved' | 'rejected' | 'waived'>>({});
  const [requirementNoteById, setRequirementNoteById] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState('');
  const [templates, setTemplates] = useState<BusinessVerificationRequirementTemplate[]>([]);
  const [rules, setRules] = useState<BusinessVerificationRule[]>([]);
  const [selectedTemplateKey, setSelectedTemplateKey] = useState('legal_business_name');
  const [selectedRuleKey, setSelectedRuleKey] = useState('business_compliance_attestation_required');
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [templateEvidenceType, setTemplateEvidenceType] = useState('text');
  const [templateRequired, setTemplateRequired] = useState(true);
  const [templateSortOrder, setTemplateSortOrder] = useState('10');
  const [templateStatus, setTemplateStatus] = useState<'active' | 'inactive' | 'archived'>('active');
  const [templateMetadataText, setTemplateMetadataText] = useState('{}');
  const [ruleTitle, setRuleTitle] = useState('');
  const [ruleDescription, setRuleDescription] = useState('');
  const [ruleSeverity, setRuleSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('high');
  const [ruleStatus, setRuleStatus] = useState<'active' | 'inactive' | 'archived'>('active');
  const [ruleCriteriaText, setRuleCriteriaText] = useState('{}');
  const [ruleEnforcementText, setRuleEnforcementText] = useState('{}');
  const [ruleMetadataText, setRuleMetadataText] = useState('{}');
  const [statusMessage, setStatusMessage] = useState('Loading business verification queue...');
  const [isSaving, setIsSaving] = useState(false);

  const selectedRequest = useMemo(
    () => queue.find((request) => request.id === selectedRequestId) ?? null,
    [queue, selectedRequestId],
  );

  const selectedTemplate = useMemo(
    () => templates.find((item) => item.requirementKey === selectedTemplateKey) ?? null,
    [templates, selectedTemplateKey],
  );

  const selectedRule = useMemo(
    () => rules.find((item) => item.ruleKey === selectedRuleKey) ?? null,
    [rules, selectedRuleKey],
  );

  const loadQueue = async (): Promise<void> => {
    const [nextQueue, nextTemplates, nextRules] = await Promise.all([
      listBusinessOnboardingRequests({ status: statusFilter, limit: 200 }),
      listBusinessVerificationRequirementTemplates(),
      listBusinessVerificationRules(),
    ]);

    setQueue(nextQueue);
    setTemplates(nextTemplates);
    setRules(nextRules);

    if (!selectedRequestId && nextQueue.length > 0) {
      setSelectedRequestId(nextQueue[0].id);
    } else if (selectedRequestId && !nextQueue.find((item) => item.id === selectedRequestId)) {
      setSelectedRequestId(nextQueue[0]?.id ?? '');
    }

    if (!nextTemplates.find((item) => item.requirementKey === selectedTemplateKey) && nextTemplates.length > 0) {
      setSelectedTemplateKey(nextTemplates[0].requirementKey);
    }

    if (!nextRules.find((item) => item.ruleKey === selectedRuleKey) && nextRules.length > 0) {
      setSelectedRuleKey(nextRules[0].ruleKey);
    }

    setStatusMessage('Business verification queue synced.');
  };

  const loadSelectedRequestDetails = async (): Promise<void> => {
    if (!selectedRequestId) {
      setRequirements([]);
      setAuditEvents([]);
      return;
    }

    const [nextRequirements, nextAuditEvents] = await Promise.all([
      listBusinessOnboardingRequirementSubmissions(selectedRequestId),
      listBusinessVerificationAuditEvents(selectedRequestId),
    ]);

    setRequirements(nextRequirements);
    setAuditEvents(nextAuditEvents);
  };

  useEffect(() => {
    void loadQueue().catch(() => {
      setStatusMessage('Unable to load business verification queue.');
    });
  }, [statusFilter]);

  useEffect(() => {
    void loadSelectedRequestDetails().catch(() => {
      setStatusMessage('Unable to load request detail.');
    });
  }, [selectedRequestId]);

  useEffect(() => {
    if (!selectedTemplate) return;

    setTemplateTitle(selectedTemplate.title);
    setTemplateDescription(selectedTemplate.description);
    setTemplateEvidenceType(selectedTemplate.evidenceType);
    setTemplateRequired(selectedTemplate.isRequired);
    setTemplateSortOrder(String(selectedTemplate.sortOrder));
    setTemplateStatus(selectedTemplate.status);
    setTemplateMetadataText(toJsonText(selectedTemplate.metadata));
  }, [selectedTemplate]);

  useEffect(() => {
    if (!selectedRule) return;

    setRuleTitle(selectedRule.title);
    setRuleDescription(selectedRule.description);
    setRuleSeverity(selectedRule.severity);
    setRuleStatus(selectedRule.status);
    setRuleCriteriaText(toJsonText(selectedRule.criteria));
    setRuleEnforcementText(toJsonText(selectedRule.enforcement));
    setRuleMetadataText(toJsonText(selectedRule.metadata));
  }, [selectedRule]);

  const handleReview = async (action: 'approve' | 'reject' | 'request_resubmission'): Promise<void> => {
    if (!selectedRequest || !profile?.id) {
      setStatusMessage('Select a request and ensure admin session is active.');
      return;
    }

    setIsSaving(true);
    setStatusMessage('');

    try {
      const requirementDecisions = requirements
        .map((item) => {
          const decision = requirementDecisionById[item.id];
          if (!decision) return null;
          return {
            requirementId: item.id,
            status: decision,
            reviewerNotes: requirementNoteById[item.id] ?? '',
          };
        })
        .filter((item): item is { requirementId: string; status: 'approved' | 'rejected' | 'waived'; reviewerNotes?: string } => Boolean(item));

      await reviewBusinessOnboardingRequest({
        requestId: selectedRequest.id,
        action,
        reviewerId: profile.id,
        reviewerNotes: reviewNotes,
        requirementDecisions,
      });

      await loadQueue();
      await loadSelectedRequestDetails();
      setStatusMessage(`Request ${selectedRequest.id.slice(0, 8)} ${action.replace('_', ' ')}.`);
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to complete review action.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveTemplate = async (): Promise<void> => {
    if (!selectedTemplateKey.trim()) {
      setStatusMessage('Requirement key is required.');
      return;
    }

    setIsSaving(true);
    setStatusMessage('');

    try {
      await upsertBusinessVerificationRequirementTemplate({
        requirementKey: selectedTemplateKey.trim(),
        title: templateTitle.trim(),
        description: templateDescription.trim(),
        evidenceType: templateEvidenceType.trim(),
        isRequired: templateRequired,
        sortOrder: Number(templateSortOrder) || 10,
        status: templateStatus,
        metadata: parseJsonObject(templateMetadataText),
      });

      await loadQueue();
      setStatusMessage('Requirement template saved.');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to save requirement template.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveRule = async (): Promise<void> => {
    if (!selectedRuleKey.trim()) {
      setStatusMessage('Rule key is required.');
      return;
    }

    setIsSaving(true);
    setStatusMessage('');

    try {
      await upsertBusinessVerificationRule({
        ruleKey: selectedRuleKey.trim(),
        title: ruleTitle.trim(),
        description: ruleDescription.trim(),
        status: ruleStatus,
        severity: ruleSeverity,
        criteria: parseJsonObject(ruleCriteriaText),
        enforcement: parseJsonObject(ruleEnforcementText),
        metadata: parseJsonObject(ruleMetadataText),
      });

      await loadQueue();
      setStatusMessage('Verification rule saved.');
    } catch (error) {
      setStatusMessage(error instanceof Error ? error.message : 'Unable to save verification rule.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <Card className="border border-border bg-surface-elevated">
        <p className="text-sm uppercase tracking-[0.24em] text-accent/70">Business Verification</p>
        <h1 className="mt-2 text-3xl font-semibold text-foreground">Onboarding approvals and compliance controls</h1>
        <p className="mt-2 text-sm text-muted">
          Review advertiser onboarding requests, approve or reject verification, and manage configurable compliance templates and rules.
        </p>
      </Card>

      <Card className="space-y-4 border border-border bg-surface-elevated">
        <div className="flex flex-wrap items-end gap-4">
          <label className="grid gap-2">
            <span className="text-sm text-muted">Status filter</span>
            <select className="input-base" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as BusinessOnboardingRequestStatus | 'all')}>
              <option value="all">all</option>
              <option value="submitted">submitted</option>
              <option value="in_review">in review</option>
              <option value="resubmission_requested">resubmission requested</option>
              <option value="approved">approved</option>
              <option value="rejected">rejected</option>
            </select>
          </label>
          <Button variant="ghost" onClick={() => void loadQueue()} disabled={isSaving}>Refresh queue</Button>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted">
                <th className="py-2 pr-4">Business</th>
                <th className="py-2 pr-4">Owner</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 pr-4">Submitted</th>
                <th className="py-2 pr-4">Updated</th>
              </tr>
            </thead>
            <tbody>
              {queue.map((item) => (
                <tr
                  key={item.id}
                  className={`cursor-pointer border-b border-border/70 ${selectedRequestId === item.id ? 'bg-accent-soft/20' : ''}`}
                  onClick={() => setSelectedRequestId(item.id)}
                >
                  <td className="py-2 pr-4 font-medium text-foreground">{item.businessName}</td>
                  <td className="py-2 pr-4">{item.ownerEmail || item.ownerId}</td>
                  <td className="py-2 pr-4">{item.status}</td>
                  <td className="py-2 pr-4">{item.submittedAt ? new Date(item.submittedAt).toLocaleString() : '-'}</td>
                  <td className="py-2 pr-4">{new Date(item.updatedAt).toLocaleString()}</td>
                </tr>
              ))}
              {queue.length === 0 ? (
                <tr>
                  <td className="py-6 text-muted" colSpan={5}>No onboarding requests found for this filter.</td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="space-y-4 border border-border bg-surface-elevated">
        <h2 className="text-2xl font-semibold text-foreground">Request review</h2>
        {selectedRequest ? (
          <>
            <p className="text-sm text-muted">
              Reviewing {selectedRequest.businessName} ({selectedRequest.status}) for owner {selectedRequest.ownerEmail || selectedRequest.ownerId}.
            </p>

            <div className="grid gap-4">
              {requirements.map((item) => (
                <div key={item.id} className="rounded border border-border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="text-xs text-muted">{item.requirementKey} • current: {item.status}</p>
                    </div>
                    <select
                      className="input-base"
                      value={requirementDecisionById[item.id] ?? ''}
                      onChange={(event) => {
                        const next = event.target.value as 'approved' | 'rejected' | 'waived' | '';
                        setRequirementDecisionById((current) => {
                          if (!next) {
                            const clone = { ...current };
                            delete clone[item.id];
                            return clone;
                          }
                          return { ...current, [item.id]: next };
                        });
                      }}
                    >
                      <option value="">no decision</option>
                      <option value="approved">approved</option>
                      <option value="rejected">rejected</option>
                      <option value="waived">waived</option>
                    </select>
                  </div>
                  <textarea
                    className="input-base mt-3 min-h-[5rem] text-xs"
                    placeholder="Requirement reviewer note"
                    value={requirementNoteById[item.id] ?? ''}
                    onChange={(event) => setRequirementNoteById((current) => ({ ...current, [item.id]: event.target.value }))}
                  />
                </div>
              ))}
            </div>

            <label className="grid gap-2">
              <span className="text-sm text-muted">Review notes</span>
              <textarea
                className="input-base min-h-[8rem]"
                value={reviewNotes}
                onChange={(event) => setReviewNotes(event.target.value)}
                placeholder="Summary notes for advertiser"
              />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void handleReview('approve')} disabled={isSaving}>{isSaving ? 'Saving...' : 'Approve'}</Button>
              <Button variant="ghost" onClick={() => void handleReview('request_resubmission')} disabled={isSaving}>Request resubmission</Button>
              <Button variant="ghost" onClick={() => void handleReview('reject')} disabled={isSaving}>Reject</Button>
            </div>

            <div>
              <h3 className="text-lg font-semibold text-foreground">Audit events</h3>
              <ul className="mt-2 space-y-2 text-xs text-muted">
                {auditEvents.map((event) => (
                  <li key={event.id} className="rounded border border-border p-2">
                    <p className="font-medium text-foreground">{event.eventType}</p>
                    <p>{new Date(event.createdAt).toLocaleString()} • actor {event.actorRole ?? 'unknown'}</p>
                  </li>
                ))}
                {auditEvents.length === 0 ? <li>No audit events available for this request.</li> : null}
              </ul>
            </div>
          </>
        ) : (
          <p className="text-sm text-muted">Select an onboarding request from the queue to review details.</p>
        )}
      </Card>

      <Card className="space-y-4 border border-border bg-surface-elevated">
        <h2 className="text-2xl font-semibold text-foreground">Requirement templates</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="text-sm text-muted">Requirement key</span>
            <input className="input-base" value={selectedTemplateKey} onChange={(event) => setSelectedTemplateKey(event.target.value)} list="business-requirement-keys" />
            <datalist id="business-requirement-keys">
              {templates.map((item) => (
                <option key={item.id} value={item.requirementKey} />
              ))}
            </datalist>
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Title</span>
            <input className="input-base" value={templateTitle} onChange={(event) => setTemplateTitle(event.target.value)} />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Description</span>
            <input className="input-base" value={templateDescription} onChange={(event) => setTemplateDescription(event.target.value)} />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Evidence type</span>
            <input className="input-base" value={templateEvidenceType} onChange={(event) => setTemplateEvidenceType(event.target.value)} />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Sort order</span>
            <input className="input-base" value={templateSortOrder} onChange={(event) => setTemplateSortOrder(event.target.value)} />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Status</span>
            <select className="input-base" value={templateStatus} onChange={(event) => setTemplateStatus(event.target.value as 'active' | 'inactive' | 'archived')}>
              <option value="active">active</option>
              <option value="inactive">inactive</option>
              <option value="archived">archived</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-muted">
            <input type="checkbox" checked={templateRequired} onChange={(event) => setTemplateRequired(event.target.checked)} />
            Required
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Metadata JSON</span>
            <textarea className="input-base min-h-[8rem] font-mono text-xs" value={templateMetadataText} onChange={(event) => setTemplateMetadataText(event.target.value)} />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void handleSaveTemplate()} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save template'}</Button>
        </div>
      </Card>

      <Card className="space-y-4 border border-border bg-surface-elevated">
        <h2 className="text-2xl font-semibold text-foreground">Verification rules</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="grid gap-2">
            <span className="text-sm text-muted">Rule key</span>
            <input className="input-base" value={selectedRuleKey} onChange={(event) => setSelectedRuleKey(event.target.value)} list="business-rule-keys" />
            <datalist id="business-rule-keys">
              {rules.map((item) => (
                <option key={item.id} value={item.ruleKey} />
              ))}
            </datalist>
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Title</span>
            <input className="input-base" value={ruleTitle} onChange={(event) => setRuleTitle(event.target.value)} />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Description</span>
            <input className="input-base" value={ruleDescription} onChange={(event) => setRuleDescription(event.target.value)} />
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Severity</span>
            <select className="input-base" value={ruleSeverity} onChange={(event) => setRuleSeverity(event.target.value as 'low' | 'medium' | 'high' | 'critical')}>
              <option value="low">low</option>
              <option value="medium">medium</option>
              <option value="high">high</option>
              <option value="critical">critical</option>
            </select>
          </label>

          <label className="grid gap-2">
            <span className="text-sm text-muted">Status</span>
            <select className="input-base" value={ruleStatus} onChange={(event) => setRuleStatus(event.target.value as 'active' | 'inactive' | 'archived')}>
              <option value="active">active</option>
              <option value="inactive">inactive</option>
              <option value="archived">archived</option>
            </select>
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Criteria JSON</span>
            <textarea className="input-base min-h-[8rem] font-mono text-xs" value={ruleCriteriaText} onChange={(event) => setRuleCriteriaText(event.target.value)} />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Enforcement JSON</span>
            <textarea className="input-base min-h-[8rem] font-mono text-xs" value={ruleEnforcementText} onChange={(event) => setRuleEnforcementText(event.target.value)} />
          </label>

          <label className="grid gap-2 md:col-span-2">
            <span className="text-sm text-muted">Metadata JSON</span>
            <textarea className="input-base min-h-[8rem] font-mono text-xs" value={ruleMetadataText} onChange={(event) => setRuleMetadataText(event.target.value)} />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void handleSaveRule()} disabled={isSaving}>{isSaving ? 'Saving...' : 'Save rule'}</Button>
        </div>
      </Card>

      {statusMessage ? (
        <Card className="border border-border bg-surface-elevated">
          <p className="text-sm text-muted">{statusMessage}</p>
        </Card>
      ) : null}
    </div>
  );
}
