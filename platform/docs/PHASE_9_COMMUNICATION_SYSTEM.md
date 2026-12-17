# Phase 9: Communication System

## Scope Delivered

This phase adds a configurable communication layer for:

- Internal messaging
- Email notifications
- Push notifications
- SMS notifications (optional)
- Live announcements
- Promotional notifications
- Editable templates for all communication surfaces

## Frontend Surfaces

### Admin page

- Route: `/admin/communications`
- File: `src/features/admin/pages/CommunicationSystemPage.tsx`
- Capabilities:
  - Enable/disable email, push, SMS, promotional, and live announcement channels
  - Configure timezone and quiet hours
  - Edit template content and channel coverage
  - Target all users or selected users
  - Send internal messages
  - Publish live announcements
  - Send promotional notifications

### Navigation

- Admin sidebar entry added:
  - `Communications` -> `/admin/communications`

## API Layer

### Communication settings and sending APIs

- File: `src/services/api/communications.ts`
- Stores communication configuration in `platform_settings` under key `communication_config`
- Provides:
  - `listCommunicationConfig`
  - `updateCommunicationConfig`
  - `sendInternalMessage`
  - `publishLiveAnnouncement`
  - `sendPromotionalNotification`

## Database Changes

Migration: `supabase/migrations/006_communication_system.sql`

### Updated table

- `user_notifications`
  - Added `channel`
  - Added `category`
  - Added `template_key`
  - Added `is_promotional`
  - Added `metadata`

### New tables

- `communication_templates`
- `communication_campaigns`

### Security and policies

- Added super admin insert policy for `user_notifications`
- Enabled RLS on communication tables
- Added authenticated read + super admin manage policies

### Seed data

- Template seeds for:
  - internal messages
  - email verification
  - password reset
  - reward updates
  - live announcements
  - promotional blast
- Seeded default `communication_config` in `platform_settings`

## Notification Typing

`src/types/auth.ts` extends notification objects with optional:

- `channel`
- `category`
- `templateKey`
- `isPromotional`
- `metadata`

`src/services/api/auth.ts` now fetches these fields from `user_notifications`.

## Operational Notes

- SMS is optional and disabled by default in global settings.
- Channel/provider dispatch (SMTP, APNs/FCM, SMS gateway) is configuration-ready, but external provider delivery wiring is intentionally left for infra credentials and provider onboarding.

## Phase 9.1: Notification Center Consolidation (Aug 2026)

### Implemented in this phase

- Notification Center now includes direct compose and send controls for:
  - Internal messages
  - Live announcements
  - Promotional notifications
- Admins can target all users or selected users from the same page.
- Promotional sends support per-send channel selection across:
  - in-app
  - email
  - push
  - SMS
  - WhatsApp
  - Telegram
- Existing queue operations remain in the same surface:
  - Process due notifications
  - Retry failed items
  - Cancel selected queue items

### Current backend behavior

- Send actions are backend-linked through Supabase APIs and insert notification records for recipients.
- Queue operations are backend-linked to RPC worker and retry functions.

### Remaining phases

- Phase 9.2: Completed. Template editing and template listing now share `communication_templates` as the primary backend source.
- Phase 9.3: Completed in code. Provider adapters now cover email, push, and SMS-family channels (SMS/WhatsApp/Telegram) through Supabase Edge Functions.
- Phase 9.4: Completed in code. Delivery receipts table, ingestion RPC, and delivery status display are implemented.
- Phase 9.5: Completed in code. Per-channel retry policies, exponential backoff, and dead-letter requeue workflow are implemented.

## Phase 9.4 and 9.5: Delivery Receipts, Retry Policies, and Dead Letters (2026-12-15)

### What changed

- Added migration `supabase/migrations/072_notification_delivery_receipts_and_dead_letter.sql`:
  - `notification_queue` adds `next_attempt_at`, `dead_lettered_at`, and `last_delivery_status`.
  - `notification_delivery_receipts` stores `sent`, `delivered`, `bounced`, `failed`, `opened`, and `clicked` events with dedupe on `provider_event_id` and RLS policies.
  - `notification_channel_retry_policies` stores per-channel `max_retries`, `base_delay_seconds`, `backoff_multiplier`, `max_delay_seconds`, and `is_enabled` with seeded defaults for all six channels.
  - `process_notification_queue` now uses per-channel retry limits and exponential backoff, records receipts, and marks exhausted rows with `dead_lettered_at`. On a failed attempt it also copies the effective policy limit into the queue row `max_retries`, so admin counts match the active policy.
  - New RPCs: `notification_retry_delay_seconds`, `requeue_notification_dead_letter`, and `record_notification_delivery_receipt`.
- Updated `src/services/api/communications.ts`:
  - `listNotificationDeliveryReceipts`, `listNotificationChannelRetryPolicies`, `requeueNotificationDeadLetter`, `recordNotificationDeliveryReceipt`.
  - Retry math helper `computeNotificationRetryDelaySeconds` and `buildDefaultRetryPolicies`.
- Updated `src/features/admin/pages/NotificationCenterPage.tsx`:
  - Delivery receipt table, per-channel backoff policy table, dead-letter queue with requeue action, dead-letter filter, and queue detail fields.
- Tests:
  - `src/test/communications.test.ts` (retry math and defaults).
  - `src/test/notificationCenterPage.test.tsx` (receipts, policies, requeue).
  - `src/test/classroomRoadmapProgress.test.ts` (migration 072 assertions).
- Local Postgres 19 validation passed for migration 072:
  - Applied twice without error.
  - Verified 6 seeded policies, 4 RLS policies, backoff values, retry scheduling, dead-letter transition, requeue, receipt dedupe, and authenticated RLS reads.

### Still blocked

- Apply migration 072 to the target Supabase project.
- Wire provider webhook callbacks from the email, push, and SMS edge functions to `record_notification_delivery_receipt` using live provider secrets.
- Verify live queue processing and retry timing with real provider responses.

## Phase 9.2: Template Source Unification (Completed)

### What changed

- `listCommunicationConfig` now hydrates templates from `communication_templates` and merges into config shape for UI compatibility.
- `updateCommunicationConfig` now persists global toggles to `platform_settings` and upserts template edits into `communication_templates`.
- Template studio edits and live template list now use the same backend template records.

### Files

- `src/services/api/communications.ts`

## Phase 9.3: Multi-Channel Provider Adapters (Completed in Code)

### What changed

- Added Supabase Edge Function `notification-email-dispatch` for secure server-side email provider calls.
- Added Supabase Edge Function `notification-push-dispatch` for push provider webhooks.
- Added Supabase Edge Function `notification-sms-dispatch` for SMS-family provider webhooks (SMS/WhatsApp/Telegram).
- Added best-effort adapter invocation from communication send pipeline by channel.

### Required function secrets

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_ANON_KEY`
- `RESEND_API_KEY`
- `EMAIL_FROM`
- `PUSH_DISPATCH_ENDPOINT`
- `PUSH_DISPATCH_API_KEY` (optional)
- `SMS_DISPATCH_ENDPOINT`
- `SMS_DISPATCH_API_KEY` (optional)

### Files

- `supabase/functions/notification-email-dispatch/index.ts`
- `supabase/functions/notification-push-dispatch/index.ts`
- `supabase/functions/notification-sms-dispatch/index.ts`
- `src/services/api/communications.ts`

### Still left in Phase 9.3

- Delivery event ingestion back to DB for sent/delivered/bounced analytics.
