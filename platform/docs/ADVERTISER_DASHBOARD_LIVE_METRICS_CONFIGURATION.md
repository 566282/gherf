# Advertiser Dashboard Live Metrics Configuration Plan

## Goal
Keep the current advertiser dashboard section layout intact while replacing seeded/hardcoded dashboard content with live metrics sourced from Supabase-backed data.

## Current Change Applied
- Section shells remain unchanged in the business dashboard page.
- Seeded demo campaign content has been removed.
- Seeded business profile values and starter activity feed entries have been removed.
- Dashboard now starts from empty/live state and renders only loaded runtime data.

## Required Live Configuration Contract
Create a runtime-backed configuration object for each section so the UI can resolve data sources and field mappings without embedding fake values in code.

### 1) Portfolio Performance Section (`portfolio-performance`)
Required config keys:
- `source.campaigns`: campaign list provider (`campaigns` table via `listCampaigns`).
- `source.trends`: time-series provider for spend/revenue/conversions.
- `source.statusBreakdown`: status aggregate provider for donut segments.
- `source.geoBreakdown`: region aggregate provider for geo cards.
- `source.heatmap`: day x funnel aggregate provider.

Required metric fields:
- `totalBudget`, `totalSpend`, `totalRevenue`, `totalConversions`, `ctr`, `roi`
- `trendSeries[]`: `{ label, spend, revenue, conversions, ctr }`
- `statusShares[]`: `{ label, value, share }`
- `topCampaigns[]`: `{ label, conversions, revenue }`
- `regions[]`: `{ label, value }`
- `heatmap[]`: `{ day, segment, value }`

### 2) Campaign Operations Section (`campaign-operations`)
Required config keys:
- `source.businessProfile`: business identity and verification source.
- `source.reserve`: reserve/funding ledger source.
- `source.campaignActions`: mutation handlers for pause/resume/duplicate/rebudget.
- `source.conversionFeed`: conversion source stream.
- `source.activityLog`: activity events stream.

Required metric fields:
- `business`: `{ name, website, contactEmail, isRegistered, isVerified }`
- `reserve`: `{ balance, committedSpend, availableBudget }`
- `campaignSummary`: `{ totalCampaigns, activeCampaigns, pausedCampaigns, drafts }`
- `selectedCampaign`: snapshot values for budget/spend/ctr/roi/conversions/revenue
- `conversionFeed[]`: `{ id, title, channel, count, value, updatedAt }`
- `activity[]`: `{ id, title, detail, tone, createdAt }`

### 3) Activity Diagnostics Section (`activity-diagnostics`)
Required config keys:
- `source.snapshot`: diagnostics aggregate source.
- `source.spendingHistory`: historical utilization source.

Required metric fields:
- `diagnostics`: `{ drafts, reserve, impressions, clicks, conversions, roi }`
- `spendingHistory[]`: `{ label, value }`

## Suggested Supabase Data Sources
Use existing and new providers together:
- Existing: `campaigns` table via `listCampaigns`.
- Existing: `task_submissions`, `rewards`, `withdrawal_requests` for conversion and spend components.
- New recommended view/table: `business_dashboard_daily_analytics` keyed by `business_id`, `report_date`.
- New recommended RPC: `run_business_dashboard_daily_analytics_job()` for scheduled aggregation.

## Recommended Environment and Runtime Configuration
Add runtime keys (client-safe for read paths, server-side for jobs):
- `VITE_BUSINESS_METRICS_ENABLED=true`
- `VITE_BUSINESS_METRICS_DEFAULT_WINDOW_DAYS=30`
- `VITE_BUSINESS_METRICS_TREND_POINTS=6`
- `VITE_BUSINESS_METRICS_HEATMAP_SEGMENTS=Awareness,Engagement,Conversion,Retention`
- `BUSINESS_METRICS_JOB_CRON` (server-side scheduling only)

## Implementation Steps
1. Add `business_dashboard_daily_analytics` migration with RLS for business owner and admins.
2. Add aggregation RPC and schedule job.
3. Add a dedicated API service: `src/services/api/businessDashboardMetrics.ts`.
4. Replace derived placeholders in `BusinessDashboardPage` with service response bindings.
5. Add loading/empty/error states per section (no seeded values).
6. Add tests for empty-state rendering and live-state mapping.

## Test Checklist
- Dashboard renders with zero seeded content.
- Each section displays loading state before metrics arrive.
- Empty metrics show explicit "no live data" state.
- Live metrics populate all existing cards/charts without UI structure changes.
- Pause/resume/duplicate/rebudget actions still function.

## Operational Notes
- Keep metric keys stable to avoid UI regressions.
- Prefer additive schema evolution on analytics tables/views.
- Emit telemetry on missing metric keys to detect configuration drift quickly.
