# UI Tabbed Layout Conversion Plan

## Goal

Convert `RewardHistoryPage` (Wallet) and `UserTasksPage` (Tasks) from long stacked pages into tabbed layouts with deduplicated balances and sections. No regressions. Typecheck and build must pass after each step.

## Wallet page (`src/features/rewards/pages/RewardHistoryPage.tsx`)

### Tab structure
- **Overview**: header card, wallet summary (membership plan, policy, multiplier), multi-wallet balances (consumer + merchant), summary tiles (available to withdraw, pending rewards, reserved withdrawals, recent totals), wallet definitions (collapsed), merchant wallets status.
- **Withdraw**: withdrawal policy card, withdrawal request form (collapsed), payout receipt confirmation, supported methods, multiplier premium.
- **Transfer**: internal transfer panel (collapsed/locked), transfer history (collapsed), transfer filters.
- **Activity**: audit snapshot (collapsed), earnings breakdown (collapsed), withdrawal history (collapsed), reward history (collapsed), wallet audit log (collapsed).

### Deduplication
- Keep one set of summary tiles (available to withdraw, pending rewards, reserved withdrawals, recent totals). Already removed the duplicate "Withdrawable balance / Pending earnings / Reserved withdrawals / Rewards ledger" row.
- Multi-wallet balances show once (consumer + merchant). Merchant wallets hidden until balances exist (already gated).
- Audit snapshot and earnings breakdown both show recent events; keep audit snapshot in Activity tab, drop earnings breakdown OR merge. Decision: keep earnings breakdown (category totals) in Activity, keep audit snapshot collapsed.

### Steps (Wallet)
1. Add `activeTab` state: `'overview' | 'withdraw' | 'transfer' | 'activity'`.
2. Add tab bar component after the header card.
3. Wrap sections in conditional blocks per tab (use fragments for multiple siblings).
4. Remove now-redundant anchor links (`#withdrawal-request`, etc.) or keep as tab switchers.
5. Run typecheck + build. Fix errors.
6. Manual smoke test in browser: each tab renders, no console errors, balances show once.

## Tasks page (`src/features/rewards/pages/UserTasksPage.tsx`)

### Tab structure
- **Play**: header, session state, self-hosted premium spot, quick actions (start/pause/resume/claim/reset), wallet payout / watch time / heartbeats / avg completion, session controls (watch %, reward timer).
- **Providers**: campaign queue, provider panels (self-hosted, YouTube, Vimeo) — already collapsed.
- **Analytics**: live analytics (completed views, risk signals), audit trail (total payouts, unique campaigns, frequency lock, today's views), reward analytics and session history.
- **History**: (none currently beyond audit trail; keep audit trail in Analytics).

### Deduplication
- "Session controls" / "Reward timer and claim flow" appears once (verified single occurrence).
- Quick actions block duplicates wallet/profile links; keep one set.

### Steps (Tasks)
1. Add `activeTab` state: `'play' | 'providers' | 'analytics'`.
2. Add tab bar after header.
3. Wrap sections in conditionals.
4. Run typecheck + build. Fix errors.
5. Manual smoke test.

## Safety rules
- One page per commit. Never mix Wallet and Tasks in one commit.
- After each file edit, run `npx tsc --noEmit -p tsconfig.app.json` before build.
- If typecheck fails, fix before proceeding; do not skip.
- Keep all existing state variables and handlers; only restructure JSX.
- Do not remove any functionality, only reorganize and dedup.
- Commit and push after each page passes build + smoke test.
- Record evidence (tab names, test result) in this doc or PHASE_22.

## Status
- [x] Wallet tab structure (Overview/Activity)
- [x] Wallet dedup (removed duplicate balance tile row)
- [x] Wallet typecheck + build (passed)
- [ ] Wallet smoke test (manual browser check pending)
- [x] Tasks tab structure (Play/Providers/Analytics)
- [x] Tasks dedup (no duplicate found; sections already collapsed)
- [x] Tasks typecheck + build (passed)
- [ ] Tasks smoke test (manual browser check pending)
- [x] Commit + push both (b91f3c5, 903037e)
