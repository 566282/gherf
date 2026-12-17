# Phase 23: Reward Vault Operations Automation

Date: 2026-12-17

## Purpose

Move promotional reward vault lifecycle work off user refreshes and manual admin actions. Overdue reservations now expire through a server RPC, and due milestone notifications dispatch for eligible users through an admin trigger or a scheduled service-role worker.

## Implemented

### Migration 075

File: `platform/supabase/migrations/075_reward_vault_operations_automation.sql`

- Adds partial index `idx_reward_reservations_ops_active_expiry` on `promotional_reward_reservations(status, expires_at)` for `pending_unlock` and `reserved` rows.
- Adds `public.promotional_reward_run_ops(p_batch_size INTEGER DEFAULT 200)`, a `SECURITY DEFINER` RPC with `SET search_path = public`.
- Clamps batch size to 1-1000 (`NULL` uses 200).
- Caller guard:
  - Authenticated super-admin sessions can run operations.
  - Service-role worker calls run with `auth.uid()` null and are allowed.
  - Other authenticated callers receive `{ "ok": false, "error": "forbidden" }` and no rows change.
- Expiry sweep:
  - Selects active `pending_unlock` and `reserved` reservations with `expires_at <= CURRENT_TIMESTAMP` in oldest-first order up to the batch limit, using `FOR UPDATE SKIP LOCKED`.
  - Sets reservation status to `expired`.
  - Marks the `not_expired` requirement `failed` with `completed_value = 0`; other requirements stay unchanged.
  - Logs a `reward_expired` event with `amount`, `currency`, `expires_at`, and `source = reward_vault_ops`.
  - Does not change `released`, already `expired`, or `revoked` reservations.
- Reminder sweep:
  - Skips users that still have unprocessed overdue active reservations. This prevents `notify_milestones` from expiring them without a `reward_expired` event when the expiry batch limit is reached.
  - Selects distinct users with active, unexpired reservations that still need a milestone:
    - `expiring_soon`: expires within 24 hours and has no `expiring_soon` dedupe row.
    - `step_remaining`: exactly one pending incomplete requirement that is not `not_expired`, and no `step_remaining` dedupe row.
  - Orders eligible users by `user_id`, limits to the batch size, and calls `promotional_reward_notify_milestones(user_id)`.
  - Excludes reservations with existing dedupe rows, so repeated runs move to remaining users without starvation.
- Returns:

```json
{
  "ok": true,
  "batch_size": 200,
  "expired_count": 0,
  "users_checked": 0,
  "milestones_sent": 0
}
```

- Revokes execute from `PUBLIC`, `anon`, `authenticated`, and `service_role` before granting execute to `authenticated` and `service_role` only.

### Client and admin controls

- `src/services/api/promotionalRewards.ts`:
  - Adds `PromotionalRewardOperationsResult`.
  - Adds `runPromotionalRewardOperations(batchSize = 200)`, which clamps batch size to 1-1000 and calls `promotional_reward_run_ops`.
- `src/features/admin/pages/RewardSettingsPage.tsx`:
  - Adds a `Run vault ops` button in the spin analytics section.
  - Shows busy state and result counts, or a blocked/error message.
  - Refreshes reward queue and spin analytics after a successful run.

### Scheduled worker

File: `platform/supabase/functions/promotional-rewards-runner/index.ts`

- Accepts `POST` requests only.
- Uses `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY` from function environment.
- Allows the service-role bearer token for scheduled worker calls, or an authenticated super-admin session for manual calls. Returns `401` for an unauthorized caller and `403` for a non-super-admin caller.
- Reads `batchSize` from query string (default 200) and clamps to 1-1000.
- Calls `promotional_reward_run_ops` with the service-role client and returns the RPC result.
- Returns `405` for non-POST requests and `500` for missing configuration or RPC failure.

### Tests

- `src/test/rewardVaultNotifications.test.ts`:
  - Tests `runPromotionalRewardOperations` RPC wiring and payload return.
  - Checks migration 075 index, function guard, expiry sweep, requirement/event updates, reminder selection, overdue-reservation guard, and explicit grants.
- `src/test/rewardSettingsPage.test.tsx`:
  - Tests the `Run vault ops` admin action and result message.
  - Tests that a follow-up refresh failure does not replace the completed result message.

## Local validation (2026-12-17)

- Full Vitest suite (`npx vitest run`): 69 files, 219 tests passed.
- `npm run typecheck`: passed.
- `npm run build`: passed.
- Local PostgreSQL 19 validation: 36 checks passed, 0 failed across two databases:
  - Plain PostgreSQL defaults.
  - Supabase-style default privileges.
- Checks covered:
  - Migration reapply and partial index.
  - Security definer, search path, default batch argument, ACL grantees, anon denial, non-admin forbidden response, and service-role access.
  - Batch size clamp and default argument.
  - Expiry sweep count, status update, requirement update, `reward_expired` payload, and unchanged terminal reservations.
  - Reminder sweep skips users with unprocessed overdue reservations, then expires them with an event on the next run before sending reminders.
  - Reminder dispatch for `step_remaining`, `expiring_soon`, and both milestones, with three queued notification channels each.
  - Dedupe/idempotence on repeat runs.
  - No milestone dispatch for expired reservations.
  - Reminder batch fairness without starvation.
  - Expiry batch limit and draining.
  - Release regression: reward release still succeeds and dispatches the `unlocked` milestone.

This local validation uses stubbed Supabase schemas and roles. It is not validation against the target Supabase project.

## Deployment steps (blocked without credentials)

1. Apply migration `075_reward_vault_operations_automation.sql` to the target Supabase project after migrations `047_phase_17_promotional_spin_reward_vault.sql` and `074_reward_vault_milestone_notifications.sql`.
2. Confirm RPC grants and execute checks on the target project.
3. Deploy the worker:

```bash
supabase functions deploy promotional-rewards-runner
```

4. Confirm these function secrets exist in the target project: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY`. Do not expose the service-role key to the browser.
5. Schedule `POST /functions/v1/promotional-rewards-runner` (for example every 15 minutes) with Supabase Cron or an equivalent scheduler. Send `Authorization: Bearer <service-role-key>` so the worker passes its caller check.
6. Run one manual admin `Run vault ops` action and confirm expiry counts, reminder counts, dedupe rows, and queued notifications in the live project.

## Remaining live work

- Live migration apply and live RLS/auth verification.
- Worker deployment, scheduler setup, and live execution logs.
- Confirmation that the notification queue worker delivers queued `in_app`, `email`, and `push` rows with live provider secrets.
- Live observability alerts for failed worker runs, rising expiry rates, and missing reminder dispatches.
