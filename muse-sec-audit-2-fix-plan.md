# Boutique Hotel — Audit #2 Fix Plan

Source: [`muse-sec-audit-2.md`](./muse-sec-audit-2.md) (Dec 11, 2026, main `7ed1830`, refined against `617ae72`).
Findings: 1 critical, 2 high (+1 related group-webhook bug found during plan review), 9 medium, ~14 low/info. Dec 7 remediation held (14 fixed / 5 partial / 3 not-fixed-low / 0 regressed).

## Ground rules & verification

- **Workflow:** One phase = one branch + PR, Kiel merges.
- **Verification per phase:** `npm run check:adapter-drift`, `npm test`, `npx tsc --noEmit`, `npm run lint`, and `npm run build` all green; pushed tree byte-identical to local.
- **Testability:** Extract money-path and policy decision logic into `src/lib/services/paymentUtils.ts` (or domain `*Utils.ts`) with Node unit tests named after the audit findings (`A2`, `A3`, `B1`, `B2`, `B6`, etc.), matching the Phase B pattern.
- **Migrations:** New idempotent SQL files only (`supabase/migrations/20261224_*.sql` onwards — never edit applied migrations). Kiel/Antigravity applies them to live Supabase; the setup installer picks them up for fresh installs automatically.
- **Adapter drift guard:** Any new table, column used in local queries, or `.rpc(...)` call must update `src/lib/localSupabaseAdapter.ts` (and `RPC_FALLBACKS` in `scripts/check-local-adapter-drift.mjs` if intentionally unemulated) in the same commit.

Kiel is testing locally and not on Vercel right now, so nothing here is on fire; order is by severity and interlock, not urgency. **F1 before anything guest-facing, full stop.**

---

## Decisions needed from Kiel (summary)

**Decided Dec 11, 2026 (voice call): D1–D4 take the recommended defaults; D5 becomes a configurable option** (admin setting, default on) instead of hardcoded keep/remove. Nothing in F1–F6 is decision-blocked anymore.

| # | Phase | Question | Recommended default |
|---|---|---|---|
| D1 | F4 (B3) | Fixed-amount promo in group checkout: apply **once per group order** (allocated across suites) or **per suite** (up to 4×)? | **Once per group order** (penny-exact allocation via existing allocator) |
| D2 | F4 (B3) | Should one group checkout consume **1** `max_uses` or **1 per suite**? | **1** `max_uses` per group checkout |
| D3 | F5 (B8) | Waitlist signup: require **double opt-in** confirmation email, or rely on indistinguishable response + signed **unsubscribe link**? | Indistinguishable response + signed unsubscribe link first; double opt-in optional |
| D4 | F5 (B9) | Shared rate-limit store: **Postgres table via Supabase** (zero new vendor, works in Local Dev Mode) or **Upstash Redis**? | **Postgres table** (atomic upsert RPC + cron purge) |
| D5 | F6 (B8-Dec7) | Yesterday check-in grace window: keep intentional (late-night timezone check-ins) or remove? | **DECIDED: make it an admin option** (setting in hotel_settings, default on) — neither hardcoded keep nor remove |

---

## Phase F1 — Critical + highs (A1, A2, A3 + group webhook fix)

Small, surgical, highest value. One PR. No Kiel input needed.

- **A1 (Critical — `create_group_booking_holds` public EXECUTE)**
  - New migration `supabase/migrations/20261224_audit2_f1_rpc_and_vouchers.sql`:
    ```sql
    REVOKE ALL ON FUNCTION public.create_group_booking_holds(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.create_group_booking_holds(jsonb, jsonb) TO service_role;
    ```
  - Matches sibling RPCs in `20261217_gift_vouchers.sql:141-142,209-210`. No adapter change required (group holds already bypass the RPC in Local Dev Mode).

- **A2 (High — Voucher purchase amount/currency verification & replay scoping)**
  - **Schema (same F1 migration):** Add `idempotency_key text` with a unique partial index (`WHERE idempotency_key IS NOT NULL`) to `public.gift_vouchers`, plus `dispute_flagged_at timestamptz` and `dispute_note text NOT NULL DEFAULT ''` (used by A3). Mirror new fields in `localSupabaseAdapter.ts` (`gift_vouchers` rows).
  - **Pre-check & pending record (`src/app/api/gift-vouchers/purchase/route.ts`):**
    1. Enforce `idempotencyKey` as strict UUID (`z.string().uuid()`) in `PurchaseGiftVoucherSchema` (`src/lib/types/vouchers.ts:54`).
    2. Gate on `settings.enable_web_payments_sdk` (closes the F6 parity low here for free — 3 lines, prevents live voucher charges when admin disables Web Payments).
    3. Pre-check `gift_vouchers` by `idempotency_key` before calling Square. Scope replay returns strictly to normalized `purchaser_email` match (reject foreign replays with `409`, mirroring `resolveChargeIdempotency` `reject-foreign`).
    4. Use the existing `'pending'` status in `gift_vouchers.status CHECK ('pending', 'active', 'redeemed', 'void')` to insert a pending voucher row *before* Square capture (or persist `idempotency_key` on insert) and transition to `'active'` after capture — this also eliminates crash-after-capture orphans for B6.
  - **Square verification:** Assert `sqPayment.amountMoney?.amount === BigInt(amountCents)` and `(sqPayment.amountMoney?.currency || "").toUpperCase() === currency` before minting/activating. Extract `verifySquarePaymentAmount(...)` and `resolveVoucherPurchaseIdempotency(...)` into `src/lib/services/paymentUtils.ts` so both voucher purchase and group charge (F2) share the exact same check.

- **A3 (High — Voucher chargeback/refund handling + bonus group-booking webhook bug)**
  - **Voucher dispute/refund (`src/app/api/webhooks/square/route.ts`):**
    - On `refund.created` / `refund.updated` (when `mappedStatus === "completed"`) and `dispute.state.updated`, also look up `gift_vouchers` by `square_payment_id`.
    - **Policy (decided & documented):** On any completed purchase refund or dispute, void the voucher (`status = 'void'`, `remaining_amount_cents = 0`) so unspent balance cannot be redeemed. If the voucher was already partially or fully redeemed (`remaining_amount_cents < initial_amount_cents`), set `dispute_flagged_at = now()`, record `dispute_note` (including redeemed amount & Square refund/dispute ID), and emit a structured `logger.warn` — never silently edit historical booking ledgers.
  - **Bonus bug caught in plan review (`src/app/api/webhooks/square/route.ts:338-342` & `370-374`):**
    - Both the Square Dashboard refund lookup (`:338-342`) and `dispute.state.updated` lookup (`:370-374`) query `booking_payments` with `.eq("square_payment_id", ...).maybeSingle()`.
    - Group bookings (Phase 9) write 2–4 `booking_payments` rows sharing one `square_payment_id`; `.maybeSingle()` fails with PostgREST `PGRST116` (`data: null`), silently dropping Dashboard refunds and chargebacks on multi-suite stays!
    - Fix alongside A3: switch both queries to multi-row `.select(...)`:
      - On `dispute.state.updated`: mark **all** matching `booking_id`s `payment_status = 'disputed'` and revalidate.
      - On Dashboard refund: allocate the refunded cents across matching `booking_payments` rows (using `allocateGroupPaymentCents` / proportional allocator in `paymentUtils.ts`), upsert `booking_refunds` with deterministic per-leg keys, and recompute rollups for each affected booking.

- **Acceptance criteria:**
  - Unit tests in `paymentUtils.test.ts`: `A2` amount/currency mismatch rejection, `A2` foreign-email replay rejection, `A3` voucher void vs. already-redeemed flag decision, and multi-row group webhook dispute/refund allocation.
  - Live-verification note (non-blocking): confirm `SELECT has_function_privilege('anon', 'public.create_group_booking_holds(jsonb, jsonb)', 'EXECUTE');` returns `false` after applying migration, and verify Square sandbox replay behavior when touching live project.

Size: 1 migration + ~5 files + tests. Risk: low.

---

## Phase F2 — Money-path integrity (B1, B2, B6)

The interlocking group/voucher ledger fixes. Split into 2 PRs (`F2a` server routes + `F2b` client idempotency) if the diff grows past ~500 lines.

- **B1 (`src/app/api/bookings/group/charge/route.ts`)**
  - **Idempotency pre-check:** Before calling `create_group_booking_holds`, query `booking_payments` for `idempotency_key = "${idempotencyKey}:0"` (uses the existing unique index; every group has ≥2 suites). Load sibling rows (`booking_group_id`) and enforce ownership scoping (`requesterUserId` or normalized `guest_email`, via a shared helper in `paymentUtils.ts`). Return `409` on foreign replay or in-flight `pending` rows; return the existing confirmed group + fresh guest tokens on `completed` replay.
  - **Pending ledger rows before capture:** Insert `status: "pending"` `booking_payments` rows for all suites *before* calling `squareClient.payments.create`, then update them to `"completed"` (with `square_payment_id`, receipt URL, card details) after capture + `verifySquarePaymentAmount` check. This guarantees the Square webhook has ledger rows to reconcile if the server crashes post-capture.
  - **Post-capture failure compensation:** Track `capturedSquarePaymentId` in the route scope. In the `catch` block (`:488-510`):
    - If **before capture** (`!capturedSquarePaymentId`): mark pending holds/group/ledger rows `failed` as today.
    - If **after capture** (`capturedSquarePaymentId` set): attempt an automatic compensating Square refund using `deterministicUuid("group-charge-rollback:" + idempotencyKey)`. Only mark bookings/group `failed` if the compensating refund succeeds; if the refund fails, leave `booking_groups.status = 'needs_recovery'` (or keep `pending_payment` with `expires_at = null`) and log a high-severity structured error so the guest's payment is never silently abandoned.
  - **Quick parity checks folded in here:** Gate on `settings.enable_web_payments_sdk` (same 3-line check as single charge) and enforce `verifySquarePaymentAmount` on `sqPayment.amountMoney` (replacing the silent `|| groupChargeNowCents` fallback at `:406-407`).

- **B2 (Checked ledger inserts in group + single charge)**
  - **Group charge (`group/charge/route.ts:422-441`):** Destructure `{ error }` from every `booking_payments` insert/update and `booking_groups` update; throw on any error (triggering the B1 post-capture compensation path) — never confirm the group or return `200` if any suite's ledger write failed.
  - **Single charge voucher leg (`src/app/api/payments/square/charge/route.ts:462-473`):** Destructure `{ error: voucherLedgerErr }` on the `gift_voucher` ledger insert. If it fails after `redeemGiftVoucherAtomically` succeeded, immediately invoke `restoreGiftVouchersForBooking` and return `500` (never return `200 confirmed` on the `$0` path with a `pending_payment` booking or undercount `amount_paid_cents` on split-tender).

- **B6 (Client idempotency key retention)**
  - `src/components/vouchers/GiftCardPurchaseClient.tsx:161-171` and `src/app/checkout/group/page.tsx:322-324`:
    - Retain the current `idempotencyKey` across ambiguous failures (network errors, timeouts, `5xx`) so retries hit server-side idempotency instead of double-charging.
    - Rotate the key **only** on: (a) successful completion, (b) definitive pre-capture card decline (`400`/`402` or explicit server `canRotateKey: true` flag), or (c) user changing cart/suites/dates/amount/payment plan.
  - Extract `shouldRotateIdempotencyKey({ status, errorCode, cartChanged })` into `paymentUtils.ts` + tests.

- **Acceptance criteria:**
  - Unit tests named `B1`, `B2`, `B6` in `paymentUtils.test.ts` covering group replay verdicts (completed/pending/foreign), post-capture failure compensation decisions, ledger-insert failure handling, and client key-rotation rules.
  - Manual/visual check in Local Dev Mode: group checkout + gift card purchase happy path and simulated error retry.

Size: 4–6 files + tests. Risk: medium (happy path unchanged; hardens failure paths).

---

## Phase F3 — Voucher hardening (B5, B7, B4 + 2 lows)

Self-contained PR. No Kiel input needed.

- **B5 (Fail-closed in production — `src/lib/services/voucherService.ts`)**
  - Gate the non-atomic redemption (`:99-105`) and restore (`:155-169`) fallbacks strictly behind `if (isLocalDevMode())`.
  - In production (non-local-dev), any RPC error (including missing function) fails closed (`{ ok: false }` / throws) instead of falling through to racy read-check-update or returning `{ ok: true }` on ignored errors.
  - Keep `scripts/check-local-adapter-drift.mjs` (`RPC_FALLBACKS`) and `localSupabaseAdapter.ts` in sync.

- **B7 (Concurrency-safe restore RPC + void guard)**
  - New migration `supabase/migrations/20261225_audit2_f3_voucher_restore.sql` updating `public.restore_gift_voucher_for_booking(uuid, integer, text)`:
    - Lock the booking's positive `gift_voucher_redemptions` rows (`FOR UPDATE`) and lock each referenced `gift_vouchers` row (`SELECT status INTO v_status FROM public.gift_vouchers WHERE id = v_rec.voucher_id FOR UPDATE`) before computing `v_already_reversed` and updating.
    - Skip `v_status = 'void'` vouchers (do not restore balance, do not insert a negative reversal row, and do not add to `v_total_restored`) so callers know the voided voucher did not absorb the refund and can handle remaining credit properly.
    - Re-apply `REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`.
  - Mirror the `void`-skipping behavior in `localSupabaseAdapter.ts`'s emulated `restore_gift_voucher_for_booking`.

- **B4 (Longer voucher codes + kill validation oracle)**
  - `src/lib/services/voucherUtils.ts`: Generate 10-char suffixes (`GIFT-PS-XXXXXXXXXX`, ~50 bits of entropy) for new vouchers while accepting both legacy 6-char and new 10-char formats in validation regexes.
  - `src/app/api/gift-vouchers/validate/route.ts`: Collapse not-found, void, pending, and $0-balance responses into one identical `400` response (`{ error: "This gift voucher is invalid or has no remaining balance." }`) to remove the enumeration oracle.

- **2 Lows folded in:**
  - **Admin override refund (`src/lib/services/bookingAction.ts:247-339`):** Restore voucher portion (via `restoreVoucherPaymentsForBooking`) alongside or before card refund so guests do not lose voucher value on admin override refunds.
  - **Charge-decline voucher restore failure (`src/app/api/payments/square/charge/route.ts:651-668`):** Surface restore failure clearly in structured logs + response metadata (e.g. `voucherRestoreFailed: true`, actionable guest message to contact concierge with booking ref) instead of silently swallowing it.

- **Acceptance criteria:**
  - Unit tests in `voucherUtils.test.ts` + `paymentUtils.test.ts`: 10-char code generation, 6-char legacy + 10-char format acceptance, collapsed validate error mapping, and `void`-voucher restore skip accounting.
  - `npm run check:adapter-drift` green.

Size: 1 migration + ~6 files + tests. Risk: low–medium.

---

## Phase F4 — Promo semantics & atomic cap (B3 + Dec 7 B4 residual)

D1/D2 decided Dec 11: promo once per group order, 1 `max_uses` per group checkout.

- **Pricing & allocation (`src/app/api/bookings/group/quote/route.ts`, `src/app/api/bookings/group/charge/route.ts`):**
  - Assuming recommended default (once per group order): compute fixed-amount promo discount once at the group level and allocate penny-exact across suites (mirroring `allocateGroupPaymentCents`), keeping quote and charge 100% consistent.
- **Atomic cap enforcement (`src/lib/services/revenueService.ts`, `payments/square/charge/route.ts`, `bookings/group/charge/route.ts`):**
  - Remove the production read-modify-write fallback when `increment_promo_code_usage` errors (keep fallback strictly behind `isLocalDevMode()`).
  - **Order-of-operations fix (important):** Incrementing *after* confirmation lets two concurrent bookings both claim the last promo slot; incrementing *before* Square capture without rollback burns `max_uses` on declined cards.
    - Add a small `decrement_promo_code_usage(p_promo_id uuid)` RPC (service-role only, floors at `0`) in `supabase/migrations/20261226_audit2_f4_promo_atomic.sql`.
    - Claim the promo slot via `increment_promo_code_usage` **before** Square capture and gate proceeding on its boolean result (return `409` `"This promo code has reached its usage limit."` if `false`).
    - If Square capture fails/declines, release the slot via `decrement_promo_code_usage`.
- **Acceptance criteria:**
  - Unit tests for group fixed-amount vs. percentage promo allocation (penny-exact sum check) and atomic claim/release decisions.
  - `npm run check:adapter-drift` green (update `RPC_FALLBACKS` or emulate `decrement_promo_code_usage` in local adapter).

Size: 1 migration + ~4 files + tests. Risk: medium (pricing math).

---

## Phase F5 — Abuse surface & shared rate limiting (B8, B9 + related lows)

D3/D4 decided Dec 11: indistinguishable response + signed unsubscribe (no double opt-in), Postgres rate-limit store.

Largest phase; split into **F5a (B9 shared rate limiter)** and **F5b (B8 waitlist + messaging/pre-checkin lows)** so each PR stays reviewable.

### F5a — Shared rate limiter (B9 / Dec 7 A5)
- **Centralize client IP extraction (`src/lib/security.ts`):** Add `getClientIp(request)` (prefer `x-real-ip` / `x-vercel-forwarded-for`, falling back to `x-forwarded-for`) so all 14+ rate-limited routes stop hand-parsing `x-forwarded-for.split(",")[0]`.
- **DB-backed store (assuming D4 = Postgres):**
  - New migration `supabase/migrations/20261227_audit2_f5_rate_limits.sql`: `public.api_rate_limits` table (RLS deny-by-default) + atomic `check_and_increment_rate_limit(p_key text, p_max integer, p_window_seconds integer)` RPC (`INSERT ... ON CONFLICT DO UPDATE`, service-role only) + `purge_expired_rate_limits()` RPC.
  - Wire `purge_expired_rate_limits()` into an existing daily cron (e.g. `pre-arrival-cron` or `scheduled-messages-cron`) so the table stays bounded.
  - Convert `checkRateLimit` to `async` and update all 14 existing callers under `src/app/api/**` plus add rate limiting to `src/app/api/bookings/group/quote/route.ts` (promo/pricing scraping low) and per-email velocity limit on `src/app/api/gift-vouchers/purchase/route.ts`.
  - Mirror `api_rate_limits` + RPC emulation in `src/lib/localSupabaseAdapter.ts` so zero-env local dev stays working and `check:adapter-drift` passes.

### F5b — Waitlist privacy/CASL & guest endpoint hardening (B8 + lows)
- **B8 (`src/app/api/waitlist/route.ts`, `src/lib/services/waitlistService.ts`):**
  - Return an indistinguishable `{ success: true }` response on both new and duplicate signups (drop `alreadySubscribed` and `id` from the public POST response).
  - Add HMAC-signed waitlist unsubscribe tokens (reusing `guestToken.ts` secret with a distinct domain separator `waitlist-unsubscribe:v1:${id}:${email}` so tokens cannot cross domains) + `GET`/`POST /api/waitlist/unsubscribe` endpoint.
  - Include the signed unsubscribe link in waitlist availability-alert emails.
  - Fix manual waitlist alert (`waitlistService.ts:158-227`) to respect `status === "active"` and skip `unsubscribed` entries.
  - (If D3 = double opt-in: add `pending_confirmation` status + confirm endpoint.)
- **Related lows folded in:**
  - **Messaging (`src/app/api/bookings/messages/route.ts` + `BookingMessagesPanel.tsx`):** Pass guest token via `x-guest-token` header on GET instead of query string; gate guest posting on booking status (block `cancelled` / `failed` / stays checked out >30 days ago).
  - **Pre-checkin (`src/app/api/bookings/pre-checkin/route.ts`):** Add arrival-window guard (e.g., reject cancelled/failed/past stays) and preserve original `house_rules_accepted_at` on repeat edits instead of overwriting it.

Size: 1 migration + ~18 files (mostly mechanical `await checkRateLimit(...)` updates) + tests. Risk: medium.

---

## Phase F6 — Low sweep & hygiene

Opportunistic cleanup, one PR, each item small and independent:

- **Error leakage (`src/app/api/rooms/route.ts:48,136,200` + `src/app/api/channels/**`):** Log raw DB errors via `logger.error` and return generic client-safe messages (closes Dec 7 A6 residual).
- **`email_logs` retention (Dec 7 A9 residual):** Call `purge_old_email_logs(90)` from an existing daily cron.
- **Webhook stale-`received` row sweep (Dec 7 B1 residual):** In `webhooks/square/route.ts`, if an existing `square_webhook_events` row has `status = 'received'` and `created_at < now() - interval '5 minutes'`, reclaim and reprocess it instead of treating it as a permanent duplicate.
- **Cron auth single source of truth (`src/lib/services/channelService.ts:153-171`):** Prefer `CRON_SECRET` when configured instead of accepting either `CRON_SECRET` or Vault hash simultaneously, so rotating one credential cleanly revokes old callers.
- **Scheduled-messages cron (`src/app/api/bookings/scheduled-messages-cron/route.ts`):** Distinguish Postgres unique violation (`23505`, true dedupe) from real DB errors, and allow retry when email delivery fails after insert (or record `email_sent_at`).
- **CRM data volume (`src/app/admin/guests/page.tsx`):** Move aggregation/search/pagination server-side instead of shipping up to 2,000 bookings + 1,000 profiles to the browser.
- **Group charge remaining parity lows (`src/app/api/bookings/group/charge/route.ts`):** Add pending-hold cap, per-suite occupancy validation, and require session `userId` email match (same as single charge).
- **CSP & config hygiene (`next.config.ts`):** Document Square Web Payments SDK `unsafe-inline` requirement (or migrate to nonces if feasible); remove stale `@radix-ui/*` entries from `optimizePackageImports`.
- **Yesterday check-in grace (D5 / Dec 7 B8):** Make it a configurable admin option (hotel_settings toggle, default on) per Kiel's Dec 11 call; document the setting.
- **Legacy UUID-prefix lookup (Dec 7 A10 residual):** Skip until live DB confirms zero code-less legacy bookings.

---

## Parked / out of band

- **Guest-token fail-closed (Dec 7 A2 residual / "A4"):** Parked per Kiel while testing locally; require `GUEST_TOKEN_SECRET` unconditionally before guest-facing Vercel launch.
- **`npm audit` in CI:** Registry is blocked from this VM (`403 policy_denied`); add a non-blocking or gated `npm audit --audit-level=high` step in `.github/workflows/ci.yml` via desktop-gh push.
- **Pre-launch live verification checklist** (run once before turning on public traffic on Vercel/Supabase):
  1. Confirm migrations `20261214` through latest `2026122x` are applied to live Supabase.
  2. Run `SELECT has_function_privilege('anon', 'public.create_group_booking_holds(jsonb, jsonb)', 'EXECUTE');` → must be `false`.
  3. Confirm `GUEST_TOKEN_SECRET` (independent 32-byte random) and `CRON_SECRET` are set in Vercel env vars.
  4. Verify `x-real-ip` / `x-vercel-forwarded-for` behavior on Vercel deployment (B9).
  5. Test Square sandbox idempotent replay with mismatched amount (A2 confirmation).
  6. Check live DB for pre-fix `email_logs.html_body` rows and legacy code-less bookings (A9/A10).

---

## Suggested execution order

**F1** → **F2** → **F3** → **F4** → **F5a / F5b** → **F6**. (All decisions D1–D5 settled Dec 11.)

- **F1** alone eliminates the critical, both highs, and the newly discovered group-booking webhook bug.
- **F2 + F3** harden all money-movement and voucher integrity paths with zero external dependencies.
- **F4–F6** close promo races, abuse surfaces, and remaining lows cleanly ahead of Vercel launch.
