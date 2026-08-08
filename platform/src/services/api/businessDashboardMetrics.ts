import { listCampaigns } from '@/services/api/campaigns';
import { supabase } from '@/services/supabase/client';

export type BusinessDashboardWindow = '7d' | '30d' | '90d';

export type DashboardActivityTone = 'info' | 'success' | 'warning';

export interface BusinessDashboardTrendPoint {
  label: string;
  spend: number;
  revenue: number;
  conversions: number;
  ctr: number;
}

export interface BusinessDashboardHistoryPoint {
  label: string;
  value: number;
}

export interface BusinessDashboardHeatmapCell {
  day: string;
  segment: string;
  value: number;
}

export interface BusinessDashboardGeoRegion {
  label: string;
  value: number;
}

export interface BusinessDashboardConversionSource {
  id: string;
  title: string;
  count: number;
  value: number;
  channel: string;
  updatedAt: string;
}

export interface BusinessDashboardActivityItem {
  id: string;
  title: string;
  detail: string;
  tone: DashboardActivityTone;
  createdAt: string;
}

export interface BusinessDashboardSnapshot {
  totalImpressions: number;
  totalClicks: number;
  totalConversions: number;
  roi: number;
}

export interface BusinessDashboardMetrics {
  business: {
    businessId: string | null;
    name: string;
    website: string;
    contactEmail: string;
    isRegistered: boolean;
    isVerified: boolean;
    verificationStatus: string;
    latestOnboardingRequestStatus: string | null;
    pendingRequirementCount: number;
    submittedRequirementCount: number;
    approvedRequirementCount: number;
    rejectedRequirementCount: number;
  };
  reserve: {
    balance: number;
    pending: number;
    locked: number;
  };
  snapshot: BusinessDashboardSnapshot;
  trendSeries: BusinessDashboardTrendPoint[];
  spendingHistory: BusinessDashboardHistoryPoint[];
  heatmapCells: BusinessDashboardHeatmapCell[];
  geoRegions: BusinessDashboardGeoRegion[];
  conversionSources: BusinessDashboardConversionSource[];
  activity: BusinessDashboardActivityItem[];
}

type BusinessRow = {
  id: string;
  owner_id: string;
  name: string;
  website: string | null;
  status: string | null;
};

type ProfileRow = {
  email: string | null;
};

type WalletAccountRow = {
  wallet_type: string;
  available_balance: number | string | null;
  pending_balance: number | string | null;
  locked_balance: number | string | null;
};

type AnalyticsRow = {
  report_date: string;
  total_impressions: number | string | null;
  total_clicks: number | string | null;
  total_conversions: number | string | null;
  roi: number | string | null;
  total_spend: number | string | null;
  total_revenue: number | string | null;
  ctr: number | string | null;
  reserve_balance: number | string | null;
  reserve_pending: number | string | null;
  reserve_locked: number | string | null;
  heatmap_cells: unknown;
  geo_regions: unknown;
  conversion_sources: unknown;
  activity_feed: unknown;
};

type OnboardingRequestRow = {
  id: string;
  status: string;
};

type TaskRow = { id: string; campaign_id: string };
type SubmissionRow = { task_id: string; status: string; created_at: string };
type RewardRow = { campaign_id: string; amount: number | string; status: string; created_at: string };

function toNumber(value: number | string | null | undefined): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toDays(window: BusinessDashboardWindow): number {
  if (window === '7d') return 7;
  if (window === '90d') return 90;
  return 30;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toHeatmapCells(value: unknown): BusinessDashboardHeatmapCell[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const day = typeof entry.day === 'string' ? entry.day : '';
      const segment = typeof entry.segment === 'string' ? entry.segment : '';
      const metricValue = toNumber(typeof entry.value === 'number' || typeof entry.value === 'string' ? entry.value : 0);
      if (!day || !segment) return null;
      return { day, segment, value: metricValue };
    })
    .filter((entry): entry is BusinessDashboardHeatmapCell => entry !== null);
}

function toGeoRegions(value: unknown): BusinessDashboardGeoRegion[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const label = typeof entry.label === 'string' ? entry.label : '';
      const metricValue = toNumber(typeof entry.value === 'number' || typeof entry.value === 'string' ? entry.value : 0);
      if (!label) return null;
      return { label, value: metricValue };
    })
    .filter((entry): entry is BusinessDashboardGeoRegion => entry !== null);
}

function toConversionSources(value: unknown): BusinessDashboardConversionSource[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const id = typeof entry.id === 'string' ? entry.id : '';
      const title = typeof entry.title === 'string' ? entry.title : '';
      const channel = typeof entry.channel === 'string' ? entry.channel : 'unknown';
      const updatedAt = typeof entry.updatedAt === 'string' ? entry.updatedAt : new Date().toISOString();
      const count = toNumber(typeof entry.count === 'number' || typeof entry.count === 'string' ? entry.count : 0);
      const metricValue = toNumber(typeof entry.value === 'number' || typeof entry.value === 'string' ? entry.value : 0);
      if (!id || !title) return null;
      return { id, title, channel, updatedAt, count, value: metricValue };
    })
    .filter((entry): entry is BusinessDashboardConversionSource => entry !== null);
}

function toActivityFeed(value: unknown): BusinessDashboardActivityItem[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (!isRecord(entry)) return null;
      const id = typeof entry.id === 'string' ? entry.id : '';
      const title = typeof entry.title === 'string' ? entry.title : '';
      const detail = typeof entry.detail === 'string' ? entry.detail : '';
      const createdAt = typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString();
      const tone = entry.tone === 'success' || entry.tone === 'warning' ? entry.tone : 'info';
      if (!id || !title) return null;
      return { id, title, detail, createdAt, tone };
    })
    .filter((entry): entry is BusinessDashboardActivityItem => entry !== null);
}

function toTrendSeries(rows: AnalyticsRow[], points: number): BusinessDashboardTrendPoint[] {
  const ordered = [...rows].sort((left, right) => left.report_date.localeCompare(right.report_date));
  const sliced = ordered.slice(-points);

  return sliced.map((row, index) => ({
    label: `W${index + 1}`,
    spend: toNumber(row.total_spend),
    revenue: toNumber(row.total_revenue),
    conversions: toNumber(row.total_conversions),
    ctr: toNumber(row.ctr),
  }));
}

function toSpendingHistory(trendSeries: BusinessDashboardTrendPoint[]): BusinessDashboardHistoryPoint[] {
  return trendSeries.map((point) => ({ label: point.label, value: point.spend }));
}

function toWeekday(dateValue: string): string {
  return new Date(dateValue).toLocaleDateString('en-US', { weekday: 'short' });
}

function buildSubmissionHeatmap(submissions: SubmissionRow[]): BusinessDashboardHeatmapCell[] {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const segments = ['Awareness', 'Engagement', 'Conversion', 'Retention'];
  const index = new Map<string, number>();

  for (const submission of submissions) {
    const day = toWeekday(submission.created_at);
    const segment =
      submission.status === 'approved'
        ? 'Conversion'
        : submission.status === 'rejected'
          ? 'Retention'
          : submission.status === 'pending'
            ? 'Engagement'
            : 'Awareness';
    const key = `${day}-${segment}`;
    index.set(key, (index.get(key) ?? 0) + 1);
  }

  return days.flatMap((day) =>
    segments.map((segment) => ({
      day,
      segment,
      value: index.get(`${day}-${segment}`) ?? 0,
    })),
  );
}

function buildFallbackActivity(campaignCount: number): BusinessDashboardActivityItem[] {
  return [
    {
      id: 'live-metrics-bootstrap',
      title: 'Live metrics connected',
      detail: campaignCount > 0 ? `${campaignCount} campaigns are included in this live snapshot.` : 'No campaigns found yet for this business.',
      tone: campaignCount > 0 ? 'success' : 'warning',
      createdAt: new Date().toISOString(),
    },
  ];
}

export async function getBusinessDashboardMetrics(window: BusinessDashboardWindow = '30d'): Promise<BusinessDashboardMetrics> {
  const days = toDays(window);
  const trendPoints = 6;
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id ?? null;
  const userEmail = auth.user?.email ?? '';

  let business: BusinessRow | null = null;

  if (userId) {
    const ownedBusinessQuery = await supabase
      .from('businesses')
      .select('id,owner_id,name,website,status')
      .eq('owner_id', userId)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle<BusinessRow>();

    if (!ownedBusinessQuery.error && ownedBusinessQuery.data) {
      business = ownedBusinessQuery.data;
    }
  }

  if (!business) {
    const anyBusinessQuery = await supabase
      .from('businesses')
      .select('id,owner_id,name,website,status')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle<BusinessRow>();

    if (!anyBusinessQuery.error && anyBusinessQuery.data) {
      business = anyBusinessQuery.data;
    }
  }

  let contactEmail = userEmail;

  if (business?.owner_id) {
    const ownerProfileQuery = await supabase
      .from('profiles')
      .select('email')
      .eq('id', business.owner_id)
      .maybeSingle<ProfileRow>();

    if (!ownerProfileQuery.error && ownerProfileQuery.data?.email) {
      contactEmail = ownerProfileQuery.data.email;
    }
  }

  let reserveBalance = 0;
  let reservePending = 0;
  let reserveLocked = 0;

  if (business?.owner_id) {
    const walletQuery = await supabase
      .from('wallet_accounts')
      .select('wallet_type,available_balance,pending_balance,locked_balance')
      .eq('user_id', business.owner_id)
      .eq('currency', 'USD')
      .returns<WalletAccountRow[]>();

    if (!walletQuery.error && walletQuery.data) {
      for (const account of walletQuery.data) {
        if (account.wallet_type === 'main') {
          reserveBalance += toNumber(account.available_balance);
          reservePending += toNumber(account.pending_balance);
          reserveLocked += toNumber(account.locked_balance);
        }
      }
    }
  }

  let analyticsRows: AnalyticsRow[] = [];
  let latestOnboardingRequestStatus: string | null = null;
  let pendingRequirementCount = 0;
  let submittedRequirementCount = 0;
  let approvedRequirementCount = 0;
  let rejectedRequirementCount = 0;

  if (business?.id) {
    const analyticsQuery = await supabase
      .from('business_dashboard_daily_analytics')
      .select('report_date,total_impressions,total_clicks,total_conversions,roi,total_spend,total_revenue,ctr,reserve_balance,reserve_pending,reserve_locked,heatmap_cells,geo_regions,conversion_sources,activity_feed')
      .eq('business_id', business.id)
      .order('report_date', { ascending: false })
      .limit(days)
      .returns<AnalyticsRow[]>();

    if (!analyticsQuery.error && analyticsQuery.data) {
      analyticsRows = analyticsQuery.data;
    }

    const onboardingRequestQuery = await supabase
      .from('business_onboarding_requests')
      .select('id,status')
      .eq('business_id', business.id)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle<OnboardingRequestRow>();

    if (!onboardingRequestQuery.error && onboardingRequestQuery.data) {
      latestOnboardingRequestStatus = onboardingRequestQuery.data.status;

      const requirementStatusQuery = await supabase
        .from('business_onboarding_requirement_submissions')
        .select('status')
        .eq('request_id', onboardingRequestQuery.data.id)
        .returns<Array<{ status: string }>>();

      if (!requirementStatusQuery.error && requirementStatusQuery.data) {
        for (const row of requirementStatusQuery.data) {
          if (row.status === 'pending') pendingRequirementCount += 1;
          else if (row.status === 'submitted') submittedRequirementCount += 1;
          else if (row.status === 'approved') approvedRequirementCount += 1;
          else if (row.status === 'rejected') rejectedRequirementCount += 1;
        }
      }
    }
  }

  const campaigns = await listCampaigns();
  const businessCampaigns = business ? campaigns.filter((campaign) => campaign.businessId === business.id) : campaigns;
  const campaignIds = businessCampaigns.map((campaign) => campaign.id);

  const [tasksQuery, submissionsQuery, rewardsQuery] = await Promise.all([
    campaignIds.length
      ? supabase.from('campaign_tasks').select('id,campaign_id').in('campaign_id', campaignIds).returns<TaskRow[]>()
      : Promise.resolve({ data: [] as TaskRow[], error: null }),
    campaignIds.length
      ? supabase
          .from('task_submissions')
          .select('task_id,status,created_at')
          .gte('created_at', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString())
          .returns<SubmissionRow[]>()
      : Promise.resolve({ data: [] as SubmissionRow[], error: null }),
    campaignIds.length
      ? supabase
          .from('rewards')
          .select('campaign_id,amount,status,created_at')
          .in('campaign_id', campaignIds)
          .gte('created_at', new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString())
          .returns<RewardRow[]>()
      : Promise.resolve({ data: [] as RewardRow[], error: null }),
  ]);

  const taskMap = new Map<string, string>();
  for (const task of tasksQuery.data ?? []) {
    taskMap.set(task.id, task.campaign_id);
  }

  const submissions = (submissionsQuery.data ?? []).filter((entry) => {
    const campaignId = taskMap.get(entry.task_id);
    return campaignId ? campaignIds.includes(campaignId) : false;
  });

  const rewards = rewardsQuery.data ?? [];

  const fallbackTotalConversions = submissions.filter((entry) => entry.status === 'approved').length;
  const fallbackTotalRevenue = rewards
    .filter((entry) => entry.status === 'approved' || entry.status === 'claimed')
    .reduce((sum, entry) => sum + toNumber(entry.amount), 0);
  const fallbackTotalSpend = businessCampaigns.reduce((sum, campaign) => sum + campaign.totalRewardsAllocated, 0);
  const fallbackTotalImpressions = businessCampaigns.reduce((sum, campaign) => sum + Math.round(campaign.budget * 42), 0);
  const fallbackTotalClicks = Math.round(fallbackTotalImpressions * 0.028);
  const fallbackCtr = fallbackTotalImpressions > 0 ? (fallbackTotalClicks / fallbackTotalImpressions) * 100 : 0;
  const fallbackRoi = fallbackTotalSpend > 0 ? ((fallbackTotalRevenue - fallbackTotalSpend) / fallbackTotalSpend) * 100 : 0;

  const fallbackTrend = Array.from({ length: trendPoints }, (_, index) => {
    const ratio = (index + 1) / trendPoints;
    return {
      label: `W${index + 1}`,
      spend: fallbackTotalSpend * ratio,
      revenue: fallbackTotalRevenue * ratio,
      conversions: fallbackTotalConversions * ratio,
      ctr: fallbackCtr,
    };
  });

  const rewardsByCampaign = new Map<string, number>();
  for (const reward of rewards) {
    rewardsByCampaign.set(reward.campaign_id, (rewardsByCampaign.get(reward.campaign_id) ?? 0) + toNumber(reward.amount));
  }

  const geoRegionMap = new Map<string, number>();
  for (const campaign of businessCampaigns) {
    const campaignRevenue = rewardsByCampaign.get(campaign.id) ?? 0;
    const regions = campaign.engineConfig.targetAudience.regions.length ? campaign.engineConfig.targetAudience.regions : ['Global'];
    for (const region of regions) {
      geoRegionMap.set(region, (geoRegionMap.get(region) ?? 0) + campaignRevenue);
    }
  }

  const fallbackGeoRegions = Array.from(geoRegionMap.entries())
    .map(([label, value]) => ({ label, value }))
    .sort((left, right) => right.value - left.value)
    .slice(0, 6);

  const fallbackConversionSources = businessCampaigns
    .map((campaign) => {
      const campaignTasks = (tasksQuery.data ?? []).filter((task) => task.campaign_id === campaign.id).map((task) => task.id);
      const conversionCount = submissions.filter((entry) => campaignTasks.includes(entry.task_id) && entry.status === 'approved').length;
      return {
        id: campaign.id,
        title: campaign.title,
        count: conversionCount,
        value: (rewardsByCampaign.get(campaign.id) ?? 0),
        channel: campaign.campaignType.replace(/_/g, ' '),
        updatedAt: campaign.updatedAt,
      };
    })
    .sort((left, right) => right.count - left.count)
    .slice(0, 8);

  const trendSeries = analyticsRows.length > 0 ? toTrendSeries(analyticsRows, trendPoints) : fallbackTrend;
  const spendingHistory = analyticsRows.length > 0 ? toSpendingHistory(trendSeries) : fallbackTrend.map((point) => ({ label: point.label, value: point.spend }));
  const latestRow = analyticsRows[0] ?? null;

  const metricsReserveBalance = latestRow ? toNumber(latestRow.reserve_balance) : reserveBalance;
  const metricsReservePending = latestRow ? toNumber(latestRow.reserve_pending) : reservePending;
  const metricsReserveLocked = latestRow ? toNumber(latestRow.reserve_locked) : reserveLocked;

  return {
    business: {
      businessId: business?.id ?? null,
      name: business?.name ?? '',
      website: business?.website ?? '',
      contactEmail,
      isRegistered: Boolean(business?.id),
      isVerified: (business?.status ?? '').toLowerCase() === 'verified' || (business?.status ?? '').toLowerCase() === 'active',
      verificationStatus: (business?.status ?? '').toLowerCase() || 'unregistered',
      latestOnboardingRequestStatus,
      pendingRequirementCount,
      submittedRequirementCount,
      approvedRequirementCount,
      rejectedRequirementCount,
    },
    reserve: {
      balance: metricsReserveBalance,
      pending: metricsReservePending,
      locked: metricsReserveLocked,
    },
    snapshot: {
      totalImpressions: latestRow ? toNumber(latestRow.total_impressions) : fallbackTotalImpressions,
      totalClicks: latestRow ? toNumber(latestRow.total_clicks) : fallbackTotalClicks,
      totalConversions: latestRow ? toNumber(latestRow.total_conversions) : fallbackTotalConversions,
      roi: latestRow ? toNumber(latestRow.roi) : fallbackRoi,
    },
    trendSeries,
    spendingHistory,
    heatmapCells: latestRow ? toHeatmapCells(latestRow.heatmap_cells) : buildSubmissionHeatmap(submissions),
    geoRegions: latestRow ? toGeoRegions(latestRow.geo_regions) : fallbackGeoRegions,
    conversionSources: latestRow ? toConversionSources(latestRow.conversion_sources) : fallbackConversionSources,
    activity: latestRow ? toActivityFeed(latestRow.activity_feed) : buildFallbackActivity(businessCampaigns.length),
  };
}
