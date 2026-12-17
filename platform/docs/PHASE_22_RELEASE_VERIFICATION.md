# Phase 22: Release Verification

Date: 2026-12-15

## Purpose

Track the release gate for the G4W/GHERF platform. Separate checks that run in the repository from checks that need live credentials or external accounts.

## Local verification completed

- TypeScript typecheck passes: `npm run typecheck`.
- Full Vitest suite passes: 72 test files, 252 tests.
- Migration 072 and 073 were applied to a local PostgreSQL 19 instance with prerequisite stubs:
  - Both migrations applied twice without error (idempotent).
  - Migration 072: validated 6 seeded retry policies, 4 RLS policies, backoff calculation, successful queue send, retry scheduling, dead-letter after 5 failed email attempts, requeue, receipt dedupe, queue delivery status update, and authenticated read policies. Validation found that queue rows kept the old `max_retries`; the function now stores the effective channel policy limit.
  - Migration 073: validated 2 skill paths, 10 nodes, 3 roadmaps, 11 steps, prerequisite chains, AI roadmap course links by `seedKey`, authenticated reads, and non-authenticated denial.
  - This is local validation with stubbed Supabase schemas and roles, not validation against the target Supabase project.
- `npm run lint` currently fails: 620 problems, 581 errors and 39 warnings. Causes include the ESLint project config not covering `supabase/functions` and many pre-existing type-aware errors in legacy files. New and modified files from this change were linted separately: new files pass; remaining errors in modified service files are on pre-existing lines.
- Regression test for migration 052 and 053 email-confirmation activation exists:
  - `platform/src/test/emailConfirmationActivation.test.tsx`
  - Checks migration 052 trigger and migration 053 backfill semantics.
  - Checks route middleware blocks `pending_verification` and `!is_active` profiles with a `/verify-email` redirect.
  - Checks active profiles pass and suspended accounts redirect to `/suspension`.
  - Checks client route guard and the `VerifyEmailPage` resend/status controls.
- Migration and service regression tests exist for:
  - `072_notification_delivery_receipts_and_dead_letter.sql` (receipts, retry policies, backoff, dead-letter, requeue RPC).
  - `073_classroom_skill_tree_and_career_roadmaps.sql` (skill tree and career roadmap tables, RLS, seeds).
- Reward vault milestone notifications are wired server-side through migration 074 dedupe (`releasePromotionalReward` sends `unlocked`; `RewardVaultWidget` refresh calls `promotional_reward_notify_milestones`), and reward vault operations automation is implemented in migration 075 with an admin control and scheduled worker. See `platform/docs/PHASE_23_REWARD_VAULT_OPERATIONS.md`. Tests are in `platform/src/test/rewardVaultNotifications.test.ts` and `platform/src/test/rewardSettingsPage.test.tsx`.
- Migration 075 passed 36 local PostgreSQL 19 checks (0 failed) across plain and Supabase-style grant schemas. Focused tests (2 files, 17 tests), `npm run typecheck`, and `npm run build` pass.
- Classroom telemetry privacy and rate-limit migration 076 passed 23 local PostgreSQL 19 checks (0 failed) in a stubbed schema after review fixes. Tests are in `platform/src/test/classroomTelemetryPrivacy.test.ts`. See `platform/docs/PHASE_19_CLASSROOM_LEARN_TO_EARN.md`.
- Classroom AI tutor provider wiring is implemented in migration 077, `platform/src/services/api/classroomTutorPolicy.ts`, `platform/src/server/classroomTutor.ts`, the `classroom-tutor` Netlify/Supabase wrappers, admin policy controls, and client wiring. Tests are in `platform/src/test/classroomTutorProvider.test.ts`; focused tests and `npm run typecheck` pass. See `platform/docs/PHASE_19_CLASSROOM_LEARN_TO_EARN.md`.
- Classroom observability alerts are implemented in migrations 078 and 079, `platform/src/services/api/classroomObservability.ts`, `platform/src/server/classroomObservabilityRunner.ts`, the `classroom-observability-runner` Netlify/Supabase wrappers, admin policy controls, and communication template wiring. Migration 079 schedules the runner every 20 minutes with Supabase cron and reads the runner URL from the Vault secret `classroom_observability_runner_url` and the service-role key from the Vault secret `classroom_observability_service_role_key`. Tests are in `platform/src/test/classroomObservabilityAlerts.test.ts` (12 tests); focused tests and `npm run typecheck` pass. See `platform/docs/PHASE_19_CLASSROOM_LEARN_TO_EARN.md`.
- All migration files in `platform/supabase/migrations/` are present (001 through 079, with existing parallel-numbered files).
- The pending-verification profile guard is now implemented in:
  - `platform/src/app/router/middleware.ts`
  - `platform/src/hooks/ProtectedRoute.tsx`
  - `platform/src/app/router/ProtectedRoute.tsx`
  - `platform/src/features/auth/pages/VerifyEmailPage.tsx`
- Flutter admin dashboard adaptivity for Phase 20 Phase 5 is implemented in `lib/src/admin/admin_dashboard.dart`. It was not analyzed or built because the Dart/Flutter SDK is not installed in this environment.

## Live RLS verification evidence (2026-12-17)

SQL-level checks run against production project `nnslrsosonhbkixegyyq` with the Supabase CLI (read-only queries):

- All 179 tables in the `public` schema have RLS enabled (`rowsecurity = true`). No table is left unprotected.
- 4 tables are RLS-enabled with zero policies: `membership_reward_cycles`, `membership_rule_audit_logs`, `membership_rule_versions`, `membership_withdrawal_schedules`. These are internal/audit tables reached through SECURITY DEFINER RPCs and service-role access only; no client-facing policy is defined for them.
- Total policy count and per-table policy distribution were not re-enumerated; the runbook's role-based browser checks (sign in as regular user, business/advertiser, super admin; attempt cross-user reads/writes) were not executed because they require live auth sessions that cannot be created safely from this environment.

Conclusion: SQL-level RLS posture passes (no unprotected tables). Live role-based allow/deny evidence still needs a real user, business/advertiser, and super-admin session per `platform/docs/RLS_VERIFICATION.md`.

## Blocked steps (need live environment or credentials)

These steps cannot be verified in this repository environment. No credentials are stored in source files.

| # | Step | Why it is blocked | When unblocked |
| --- | --- | --- | --- |
| 1 | Apply pending migrations to the target Supabase project | Needs the real project connection or Supabase CLI login (`npx convex login` style browser auth is not used here; use project credentials or SQL editor). | Apply 001-078 in order. Confirm 052, 053, 072, 073, 074, 075, 076, 077, 078 and all earlier pending migrations are applied. |
| 2 | Verify live RLS with regular user, business/advertiser, and super-admin sessions | Needs real auth sessions and live database rows. | Run `platform/docs/RLS_VERIFICATION.md` checks and capture allowed/denied evidence. |
| 3 | Confirm the live email activation flow | Needs real Supabase Auth email delivery and a live project. | Sign up with confirmation enabled, confirm the email, then sign in and confirm the profile changes from `pending_verification` to `active`. |
| 4 | Configure preview and production deployment secrets | Needs Netlify/GitHub Actions access. | Set separate `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_APP_ENV`, and server `SUPABASE_SERVICE_ROLE_KEY` values. |
| 5 | Connect external error reporting | Needs a vendor account and secret endpoint. | Set `VITE_ERROR_REPORTING_ENDPOINT` as a deployment secret, trigger a controlled test error, and verify secrets are redacted in the event. |
| 6 | Configure notification provider secrets | Needs provider accounts. | Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `PUSH_DISPATCH_ENDPOINT`, optional `PUSH_DISPATCH_API_KEY`, `SMS_DISPATCH_ENDPOINT`, optional `SMS_DISPATCH_API_KEY`. |
| 7 | Verify notification worker RPCs and reward vault operations runner on the target Supabase project | Local PostgreSQL 19 validation passed, but the target project still needs migrations 072, 074, and 075 applied and the worker scheduled. | Confirm `process_notification_queue`, `retry_notification_queue_item`, `requeue_notification_dead_letter`, `record_notification_delivery_receipt`, `notification_retry_delay_seconds`, and `promotional_reward_run_ops` exist and process rows correctly with real provider responses. Deploy and schedule `promotional-rewards-runner` with `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_ANON_KEY`, and send a service-role bearer token or use a super-admin session. |
| 8 | Run Flutter build/analyze and mobile visual checks | Flutter/Dart SDK is not installed in this VM. | Run `flutter analyze` and `flutter test`, then check the admin dashboard at 360px and desktop widths. |
| 9 | Verify classroom telemetry triggers and rate limits on the target Supabase project | Local PostgreSQL 19 validation passed, but the target project still needs migration 076 applied. | Confirm session and event inserts redact PII, reject over-limit requests with retry times, and enforce payload size caps with live authenticated sessions. |
| 10 | Verify live classroom AI tutor provider wiring | Needs migration 077 applied, the `classroom-tutor` function deployed, and a real `TUTOR_AI_API_KEY` server secret. | Set `TUTOR_AI_API_KEY` and optional `TUTOR_AI_API_URL`, deploy `classroom-tutor`, then ask a live tutor question. Confirm a provider response is stored in `learning_tutor_messages`, the daily limit returns `429`, and blocked prompts return `400`. |
| 11 | Verify live classroom observability alerts | Migration 078 and 079 applied; `classroom-observability-runner` deployed; super-admin recipients present. | Cron runs every 20 minutes via Supabase cron using Vault secrets `classroom_observability_runner_url` and `classroom_observability_service_role_key`; metrics, threshold alert, cooldown, and super-admin notification were verified with seeded data and cleaned up. |

## Local commands to rerun before release

```bash
cd platform
npm run typecheck
npx vitest run src/test/emailConfirmationActivation.test.tsx src/test/notificationCenterPage.test.tsx src/test/classroomRoadmapProgress.test.ts src/test/classroomRoadmapTutor.test.tsx src/test/classroomTelemetryPrivacy.test.ts src/test/classroomTutorProvider.test.ts src/test/communications.test.ts src/test/rewardVaultNotifications.test.ts
npm run build
# npm run lint currently fails on repository-wide pre-existing ESLint config and legacy issues.
```

## Release evidence to keep

- Migration output and schema version from the target Supabase project.
- RLS verification results for each role and ownership case.
- Auth activation smoke result for a real user account.
- CI typecheck, test, and build artifacts.
- Preview/production deployment URLs and secret checklist.
- Controlled error-reporting event and alert/rollback check results.
- Flutter analyze/test output and mobile screenshots.
