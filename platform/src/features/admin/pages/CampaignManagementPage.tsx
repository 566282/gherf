import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/app/providers/AuthProvider';
import {
  campaignTypeOptions,
  createCampaignCategory,
  createCampaignType,
  deleteCampaign,
  getCampaignDeletionWorkflow,
  listCampaignCategories,
  listCampaigns,
  listCampaignsScoped,
  listCampaignTypes,
  requestCampaignDeletion,
} from '@/services/api/campaigns';
import { getMyBusinessOnboardingState } from '@/services/api/businessVerification';
import type { CampaignVerificationMethod } from '@/types';

function formatMoney(amount: number, currency: string) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function statusStyle(status: string) {
  if (status === 'active') return 'badge bg-mint/20 text-mint';
  if (status === 'paused') return 'badge bg-amber-500/20 text-amber-300';
  if (status === 'scheduled') return 'badge bg-sky-500/20 text-sky-300';
  if (status === 'completed') return 'badge bg-emerald-500/20 text-emerald-300';
  if (status === 'archived') return 'badge bg-foreground/10 text-mist';

  return 'badge bg-slate-700 text-mist';
}

function formatType(value: string) {
  return value.split('_').join(' ');
}

export function CampaignManagementPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const campaignBasePath = location.pathname.startsWith('/admin') ? '/admin' : '/business';
  const isAdminView = campaignBasePath === '/admin';
  const [campaignTypeDraft, setCampaignTypeDraft] = useState({
    slug: '',
    label: '',
    description: '',
    defaultInstructions: '',
    defaultVerificationMethod: 'manual_review' as CampaignVerificationMethod,
  });
  const [campaignCategoryDraft, setCampaignCategoryDraft] = useState({
    slug: '',
    name: '',
    description: '',
  });
  const [isInventoryCollapsed, setIsInventoryCollapsed] = useState(false);
  const [isTrashCollapsed, setIsTrashCollapsed] = useState(true);
  const [deletingCampaignId, setDeletingCampaignId] = useState<string | null>(null);
  const [requestingDeletionCampaignId, setRequestingDeletionCampaignId] = useState<string | null>(null);
  const { data: onboardingState } = useQuery({
    queryKey: ['my-business-onboarding-state', profile?.id],
    queryFn: getMyBusinessOnboardingState,
    enabled: !isAdminView && Boolean(profile?.id),
    staleTime: 60000,
  });
  const scopedBusinessId = isAdminView ? null : onboardingState?.businessId ?? null;

  const { data: campaigns = [], isLoading, error, refetch } = useQuery({
    queryKey: ['business-campaigns', campaignBasePath, scopedBusinessId],
    queryFn: () => (isAdminView ? listCampaigns() : scopedBusinessId ? listCampaignsScoped({ businessId: scopedBusinessId }) : Promise.resolve([])),
    enabled: isAdminView || Boolean(profile?.id),
  });

  const { data: campaignTypes = [], refetch: refetchCampaignTypes } = useQuery({
    queryKey: ['campaign-types'],
    queryFn: listCampaignTypes,
  });

  const { data: campaignCategories = [], refetch: refetchCampaignCategories } = useQuery({
    queryKey: ['campaign-categories'],
    queryFn: listCampaignCategories,
  });

  const createTypeMutation = useMutation({
    mutationFn: createCampaignType,
    onSuccess: () => {
      setCampaignTypeDraft({
        slug: '',
        label: '',
        description: '',
        defaultInstructions: '',
        defaultVerificationMethod: 'manual_review',
      });
      void refetchCampaignTypes();
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: createCampaignCategory,
    onSuccess: () => {
      setCampaignCategoryDraft({ slug: '', name: '', description: '' });
      void refetchCampaignCategories();
    },
  });

  const deleteCampaignMutation = useMutation({
    mutationFn: deleteCampaign,
    onSuccess: () => {
      void refetch();
    },
    onSettled: () => {
      setDeletingCampaignId(null);
    },
  });

  const requestDeletionMutation = useMutation({
    mutationFn: (campaignId: string) => {
      const campaign = campaigns.find((item) => item.id === campaignId);
      if (!campaign) {
        throw new Error('Campaign not found.');
      }

      return requestCampaignDeletion(campaign);
    },
    onSuccess: () => {
      void refetch();
      setIsTrashCollapsed(false);
    },
    onSettled: () => {
      setRequestingDeletionCampaignId(null);
    },
  });

  const availableCampaignTypes = campaignTypes.length ? campaignTypes : campaignTypeOptions;
  const firstCampaignType = availableCampaignTypes[0]?.value ?? 'custom_tasks';
  const activeInventoryCampaigns = campaigns.filter((campaign) => campaign.status !== 'archived');
  const trashedCampaigns = campaigns.filter((campaign) => campaign.status === 'archived');

  const totalBudget = campaigns.reduce((sum, campaign) => sum + campaign.budget, 0);
  const activeCampaigns = campaigns.filter((campaign) => campaign.status === 'active').length;
  const draftCampaigns = campaigns.filter((campaign) => campaign.status === 'draft').length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-sm uppercase tracking-[0.3em] text-mint/70">Dynamic campaign engine</p>
          <h1 className="text-3xl font-semibold tracking-tight text-foreground">Campaign management</h1>
          <p className="max-w-3xl text-mist/80">
            Every campaign rule, restriction, approval mode, and reward setting is stored in campaign configuration so
            you can extend the engine without shipping code.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button variant="ghost" onClick={() => void refetch()}>
            Refresh
          </Button>
          <Button onClick={() => navigate(`${campaignBasePath}/campaigns/new?type=${firstCampaignType}`)}>
            New campaign
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="border border-foreground/5 bg-foreground/5">
          <p className="text-sm text-mist/70">Total campaigns</p>
          <p className="mt-3 text-3xl font-bold text-foreground">{campaigns.length}</p>
        </Card>
        <Card className="border border-foreground/5 bg-foreground/5">
          <p className="text-sm text-mist/70">Active campaigns</p>
          <p className="mt-3 text-3xl font-bold text-foreground">{activeCampaigns}</p>
        </Card>
        <Card className="border border-foreground/5 bg-foreground/5">
          <p className="text-sm text-mist/70">Draft campaigns</p>
          <p className="mt-3 text-3xl font-bold text-foreground">{draftCampaigns}</p>
        </Card>
        <Card className="border border-foreground/5 bg-foreground/5">
          <p className="text-sm text-mist/70">Allocated budget</p>
          <p className="mt-3 text-3xl font-bold text-foreground">{formatMoney(totalBudget, 'USD')}</p>
        </Card>
      </div>

      <Card className="space-y-5">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-semibold text-foreground">Campaign templates</h2>
            <p className="text-sm text-mist/80">Start from a preset, then tune the engine settings in the editor.</p>
          </div>
          <Link to={`${campaignBasePath}/campaigns/new`} className="text-sm text-ember/90 hover:text-ember">
            Open blank editor
          </Link>
        </div>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {availableCampaignTypes.map((option) => (
            <button
              key={option.value}
              onClick={() => navigate(`${campaignBasePath}/campaigns/new?type=${option.value}`)}
              className="rounded-2xl border border-foreground/10 bg-foreground/5 p-4 text-left transition hover:border-ember/50 hover:bg-ember/5"
            >
              <p className="text-lg font-semibold text-foreground">{option.label}</p>
              <p className="mt-2 text-sm text-mist">{option.description}</p>
            </button>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Campaign type catalog</h2>
            <p className="text-sm text-mist">Create new types here and the editor will pick them up from Supabase.</p>
          </div>
          <div className="max-h-72 space-y-3 overflow-auto rounded-2xl border border-foreground/10 bg-foreground/5 p-3">
            {availableCampaignTypes.map((type) => (
              <div key={type.value} className="rounded-xl border border-foreground/10 bg-ink/40 p-3">
                <p className="font-semibold text-foreground">{type.label}</p>
                <p className="text-xs uppercase tracking-[0.16em] text-mist/60">{type.value}</p>
                <p className="mt-1 text-sm text-mist">{type.description}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              value={campaignTypeDraft.slug}
              onChange={(event) => setCampaignTypeDraft((current) => ({ ...current, slug: event.target.value }))}
              className="input-base"
              placeholder="custom_type_slug"
            />
            <input
              value={campaignTypeDraft.label}
              onChange={(event) => setCampaignTypeDraft((current) => ({ ...current, label: event.target.value }))}
              className="input-base"
              placeholder="Campaign label"
            />
            <textarea
              value={campaignTypeDraft.description}
              onChange={(event) => setCampaignTypeDraft((current) => ({ ...current, description: event.target.value }))}
              className="input-base min-h-24 md:col-span-2"
              placeholder="Describe the type"
            />
            <textarea
              value={campaignTypeDraft.defaultInstructions}
              onChange={(event) => setCampaignTypeDraft((current) => ({ ...current, defaultInstructions: event.target.value }))}
              className="input-base min-h-24 md:col-span-2"
              placeholder="Default instructions"
            />
            <select
              value={campaignTypeDraft.defaultVerificationMethod}
              onChange={(event) => setCampaignTypeDraft((current) => ({ ...current, defaultVerificationMethod: event.target.value }))}
              className="input-base md:col-span-2"
            >
              <option value="manual_review">Manual review</option>
              <option value="automatic_verification">Automatic verification</option>
              <option value="screenshot_upload">Screenshot upload</option>
              <option value="video_proof">Video proof</option>
              <option value="link_validation">Link validation</option>
              <option value="api_verification">API verification</option>
              <option value="timer_verification">Timer verification</option>
              <option value="random_audit">Random audit</option>
            </select>
          </div>
          <Button
            onClick={() => createTypeMutation.mutate(campaignTypeDraft)}
            disabled={!campaignTypeDraft.label.trim() || createTypeMutation.isPending}
          >
            {createTypeMutation.isPending ? 'Creating...' : 'Create campaign type'}
          </Button>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Campaign categories</h2>
            <p className="text-sm text-mist">Categories are also Supabase-backed so you can grow the catalog without code changes.</p>
          </div>
          <div className="max-h-72 space-y-3 overflow-auto rounded-2xl border border-foreground/10 bg-foreground/5 p-3">
            {campaignCategories.map((category) => (
              <div key={category.id} className="rounded-xl border border-foreground/10 bg-ink/40 p-3">
                <p className="font-semibold text-foreground">{category.name}</p>
                <p className="text-xs uppercase tracking-[0.16em] text-mist/60">{category.slug}</p>
                <p className="mt-1 text-sm text-mist">{category.description ?? 'No description yet.'}</p>
              </div>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <input
              value={campaignCategoryDraft.slug}
              onChange={(event) => setCampaignCategoryDraft((current) => ({ ...current, slug: event.target.value }))}
              className="input-base"
              placeholder="category_slug"
            />
            <input
              value={campaignCategoryDraft.name}
              onChange={(event) => setCampaignCategoryDraft((current) => ({ ...current, name: event.target.value }))}
              className="input-base"
              placeholder="Category name"
            />
            <textarea
              value={campaignCategoryDraft.description}
              onChange={(event) => setCampaignCategoryDraft((current) => ({ ...current, description: event.target.value }))}
              className="input-base min-h-24 md:col-span-2"
              placeholder="Describe the category"
            />
          </div>
          <Button
            onClick={() => createCategoryMutation.mutate(campaignCategoryDraft)}
            disabled={!campaignCategoryDraft.name.trim() || createCategoryMutation.isPending}
          >
            {createCategoryMutation.isPending ? 'Creating...' : 'Create category'}
          </Button>
        </Card>
      </div>

      <Card className="space-y-4 overflow-hidden">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Campaign inventory</h2>
            <p className="text-sm text-mist">Review the active data model and jump straight into editing.</p>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-mist">
              {activeInventoryCampaigns.length} campaigns loaded{error ? ' · unable to refresh from Supabase' : ''}
            </p>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setIsInventoryCollapsed((current) => !current)}
              aria-expanded={!isInventoryCollapsed}
            >
              {isInventoryCollapsed ? 'Expand' : 'Collapse'}
            </Button>
          </div>
        </div>

        {!isInventoryCollapsed && isLoading ? (
          <p className="text-mist">Loading campaigns...</p>
        ) : !isInventoryCollapsed && activeInventoryCampaigns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-foreground/10 bg-foreground/5 p-8 text-center">
            <p className="text-lg font-semibold text-foreground">No campaigns yet</p>
            <p className="mt-2 text-sm text-mist">Create the first campaign and define its dynamic engine config.</p>
            <Button className="mt-4" onClick={() => navigate(`${campaignBasePath}/campaigns/new?type=${firstCampaignType}`)}>
              Create campaign
            </Button>
          </div>
        ) : !isInventoryCollapsed ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-foreground/10">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.2em] text-mist">
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Reward</th>
                  <th className="px-4 py-3">Rules</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/5">
                {activeInventoryCampaigns.map((campaign) => (
                  <tr key={campaign.id} className="align-top">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-foreground">{campaign.title}</p>
                      <p className="mt-1 max-w-md text-sm text-mist">{campaign.description || campaign.instructions}</p>
                    </td>
                    <td className="px-4 py-4 text-sm text-mist">{formatType(campaign.campaignType)}</td>
                    <td className="px-4 py-4 text-sm text-foreground">
                      {formatMoney(campaign.engineConfig.rewardAmount, campaign.budgetCurrency || 'USD')}
                      <p className="mt-1 text-xs text-mist">
                        Budget {formatMoney(campaign.budget, campaign.budgetCurrency || 'USD')}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-sm text-mist">
                      <p>Limit {campaign.engineConfig.completionLimit}</p>
                      <p>Daily {campaign.engineConfig.dailyLimit}</p>
                      <p>{formatType(campaign.engineConfig.verificationMethod)}</p>
                    </td>
                    <td className="px-4 py-4 text-sm text-mist">
                      <p>{formatDate(campaign.startDate)}</p>
                      <p>{formatDate(campaign.endDate)}</p>
                    </td>
                    <td className="px-4 py-4">
                      <span className={statusStyle(campaign.status)}>{campaign.status}</span>
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" onClick={() => navigate(`${campaignBasePath}/campaigns/${campaign.id}/edit`)}>
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          type="button"
                          disabled={requestDeletionMutation.isPending && requestingDeletionCampaignId === campaign.id}
                          onClick={() => {
                            if (!window.confirm(`Move campaign \"${campaign.title}\" to trash? Admin approval is required before permanent deletion.`)) {
                              return;
                            }
                            setRequestingDeletionCampaignId(campaign.id);
                            requestDeletionMutation.mutate(campaign.id);
                          }}
                        >
                          {requestDeletionMutation.isPending && requestingDeletionCampaignId === campaign.id ? 'Moving...' : 'Move to trash'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-mist">Campaign inventory is collapsed.</p>
        )}
      </Card>

      <Card className="space-y-4 overflow-hidden">
        <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Trash folder</h2>
            <p className="text-sm text-mist">
              {isAdminView
                ? 'Review archived campaigns and approve permanent deletion to remove them from the database.'
                : 'Campaigns moved to trash stay here until an admin approves permanent deletion.'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <p className="text-sm text-mist">{trashedCampaigns.length} in trash</p>
            <Button
              variant="ghost"
              type="button"
              onClick={() => setIsTrashCollapsed((current) => !current)}
              aria-expanded={!isTrashCollapsed}
            >
              {isTrashCollapsed ? 'Expand' : 'Collapse'}
            </Button>
          </div>
        </div>

        {!isTrashCollapsed && isLoading ? (
          <p className="text-mist">Loading trash folder...</p>
        ) : !isTrashCollapsed && trashedCampaigns.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-foreground/10 bg-foreground/5 p-6 text-sm text-mist">Trash folder is empty.</p>
        ) : !isTrashCollapsed ? (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-foreground/10">
              <thead>
                <tr className="text-left text-xs uppercase tracking-[0.2em] text-mist">
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Type</th>
                  <th className="px-4 py-3">Budget</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-foreground/5">
                {trashedCampaigns.map((campaign) => {
                  const deletionWorkflow = getCampaignDeletionWorkflow(campaign);

                  return (
                  <tr key={campaign.id} className="align-top">
                    <td className="px-4 py-4">
                      <p className="font-semibold text-foreground">{campaign.title}</p>
                      <p className="mt-1 max-w-md text-sm text-mist">{campaign.description || campaign.instructions}</p>
                      <p className="mt-2 text-xs text-mist/80">
                        {isAdminView
                          ? 'Archived campaign. Approve delete to permanently remove it from the database.'
                          : deletionWorkflow.requested
                            ? deletionWorkflow.approved
                              ? `Deletion approved${deletionWorkflow.approvedAt ? ` on ${formatDate(deletionWorkflow.approvedAt)}` : ''}.`
                              : 'Deletion request pending admin approval.'
                            : 'Archived campaign. Request deletion to start approval workflow.'}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-sm text-mist">{formatType(campaign.campaignType)}</td>
                    <td className="px-4 py-4 text-sm text-foreground">{formatMoney(campaign.budget, campaign.budgetCurrency || 'USD')}</td>
                    <td className="px-4 py-4 text-sm text-mist">{formatDate(campaign.updatedAt)}</td>
                    <td className="px-4 py-4 text-right">
                      {isAdminView ? (
                        <Button
                          variant="ghost"
                          type="button"
                          disabled={deleteCampaignMutation.isPending && deletingCampaignId === campaign.id}
                          onClick={() => {
                            if (!window.confirm(`Approve delete for campaign \"${campaign.title}\"? This permanently removes it from the database and cannot be undone.`)) {
                              return;
                            }
                            setDeletingCampaignId(campaign.id);
                            deleteCampaignMutation.mutate(campaign.id);
                          }}
                        >
                          {deleteCampaignMutation.isPending && deletingCampaignId === campaign.id ? 'Deleting...' : 'Approve delete'}
                        </Button>
                      ) : (
                        deletionWorkflow.approved ? (
                          <Button
                            variant="ghost"
                            type="button"
                            disabled={deleteCampaignMutation.isPending && deletingCampaignId === campaign.id}
                            onClick={() => {
                              if (!window.confirm(`Permanently delete campaign \"${campaign.title}\"? This action cannot be undone.`)) {
                                return;
                              }
                              setDeletingCampaignId(campaign.id);
                              deleteCampaignMutation.mutate(campaign.id);
                            }}
                          >
                            {deleteCampaignMutation.isPending && deletingCampaignId === campaign.id ? 'Deleting...' : 'Delete permanently'}
                          </Button>
                        ) : deletionWorkflow.requested ? (
                          <span className="text-xs text-mist">Awaiting admin approval</span>
                        ) : (
                          <Button
                            variant="ghost"
                            type="button"
                            disabled={requestDeletionMutation.isPending && requestingDeletionCampaignId === campaign.id}
                            onClick={() => {
                              if (!window.confirm(`Request deletion for campaign \"${campaign.title}\"? It will stay in trash until admin approval.`)) {
                                return;
                              }
                              setRequestingDeletionCampaignId(campaign.id);
                              requestDeletionMutation.mutate(campaign.id);
                            }}
                          >
                            {requestDeletionMutation.isPending && requestingDeletionCampaignId === campaign.id ? 'Requesting...' : 'Request deletion'}
                          </Button>
                        )
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-mist">Trash folder is collapsed.</p>
        )}
      </Card>
    </div>
  );
}
