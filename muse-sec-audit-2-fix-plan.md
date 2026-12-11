# Boutique Hotel — Audit #2 Fix Plan

Source: `~/workspace/boutique-hotel-audit2-report.md` (Dec 11, 2026, main `7ed1830`).
Findings: 1 critical, 2 high, 9 medium, ~14 low/info. Dec 7 remediation held
(14 fixed / 5 partial / 3 not-fixed-low / 0 regressed).

Ground rules (same as quality plan): one phase = one branch + PR, Kiel merges.
Verification per phase: `npm test`, `npx tsc --noEmit`, `npm run lint`,
`npm run build`, `npm run check:adapter-drift` all green; pushed tree
byte-identical to local. Money-path decision logic extracted to
`paymentUtils.ts` (or sibling utils) with unit tests named after findings,
per Phase B pattern. Migrations: new files only, never edit applied ones;
Kiel/Antigravity applies them to live Supabase (setup installer picks them up
for fresh installs automatically). Adapter drift guard must stay green —
any new table/RPC updates `localSupabaseAdapter.ts` in the same commit.

Kiel is testing locally and not on Vercel right now, so nothing here is
on fire; order is by severity and interlock, not urgency. F1 before anything
guest-facing, full stop.

---

## Phase F1 — Critical + highs (A1, A2, A3)

Small, surgical, highest value. One PR.

- **A1** New migration: `REVOKE EXECUTE ON FUNCTION
  public.create_group_booking_holds(...) FROM PUBLIC, anon, authenticated;
  GRANT EXECUTE ... TO service_role;` Match sibling RPC pattern exactly.
  No adapter change (RPC not emulated locally; group holds already
  service-role via admin client). Drift guard unaffected (no new table).
- **A2** Voucher purchase route: assert `sqPayment.amountMoney.amount ===
  amountCents` and currency match before minting (mirror group/single
  charge). Enforce UUID idempotency keys in `vouchers.ts` schema. Scope
  replay returns to purchaser email (mirror `resolveChargeIdempotency`
  reject-foreign). Extract the amount/replay decisions to `paymentUtils.ts`
  + tests.
- **A3** Webhook: on dispute/refund events, also look up
  `gift_vouchers.square_payment_id`; void/freeze the voucher, flag if
  already redeemed (log + status, no silent balance edits). Cover partial
  refunds proportionally or void-on-any — decide in implementation, document
  in PR. Tests for the decision logic.
- Live-verification note (not blocking): confirm anon grant state in
  Supabase and Square sandbox replay behaviour when Kiel next touches the
  live project; fixes are correct regardless.

Size: ~1 migration + 3 files + tests. Risk: low.

## Phase F2 — Money-path integrity (B1, B2, B6)

The interlocking group/voucher ledger fixes. Biggest phase; split into two
PRs if it grows.

- **B1** Group charge: idempotency pre-check by key before charging
  (mirror single charge), pending ledger rows before Square capture,
  ownership scoping on replay, refund-on-post-charge-failure instead of
  mark-failed-and-keep-money.
- **B2** Checked ledger inserts in group charge and single-charge voucher
  leg: insert failure must fail the request (or trigger compensating
  refund/restore), never return success with a suite left
  `pending_payment`. Split-tender `amount_paid_cents` undercount fixed by
  the same change.
- **B6** Clients (`GiftCardPurchaseClient`, group checkout) retain the
  idempotency key until success or definitive decline; rotate only on
  definitive decline or amount/cart change.
- Decision logic (pre-check verdicts, failure compensation) into
  `paymentUtils.ts` + tests named B1/B2/B6.

Size: 4–6 files + tests. Risk: medium — touches live charge flows;
behaviour-identical on the happy path, changes only failure paths.
Visual check: group checkout + gift card purchase error retry.

## Phase F3 — Voucher hardening (B5, B7, B4 + 2 lows)

- **B5** Redemption/restore fallback strictly behind `isLocalDevMode()`;
  production fails closed when RPC missing/errors. Restore no longer falls
  through on any error.
- **B7** Migration: `restore_gift_voucher_for_booking` takes `FOR UPDATE`
  locks; skip (don't silently destroy) restores into `void` vouchers.
- **B4** New voucher codes: 10-char suffix (~50 bits) instead of 6.
  Existing codes keep validating (format check accepts both lengths).
  Validate endpoint: collapse distinct not-found/void/redeemed errors into
  one generic response to kill the oracle.
- Lows folded in: admin override refund restores voucher value;
  charge-decline voucher-restore failure surfaces instead of log-only.
- Adapter: check local redemption/restore emulation matches new
  fail-closed behaviour; drift guard green.

Size: 1 migration + ~5 files + tests. Risk: low–medium.

## Phase F4 — Promo semantics (B3 + B4 residual) — DECISION NEEDED

Kiel decides intended semantics first:
1. Fixed-amount promo in group checkout: once per transaction (expected)
   or per suite (current, up to 4×)?
2. One group checkout consumes 1 `max_uses` or one per suite?

Then implement: apply promo once at transaction level (allocation across
suites penny-exact, existing allocator), gate confirmation on the atomic
increment RPC result (increment before/regardless — no discount if the
increment no-ops), remove read-modify-write fallback in production.
Tests for allocation + cap behaviour.

Size: ~3 files + tests. Risk: medium (pricing math; server-recomputed
totals everywhere help).

## Phase F5 — Abuse surface (B8, B9 + related lows) — PARTLY DECISION-GATED

- **B8** Waitlist: indistinguishable success response (no
  `alreadySubscribed`/id leak), signed unsubscribe link in alert email +
  unsubscribe endpoint, manual alert respects entry status. Double opt-in:
  Kiel's call (friction vs CASL posture).
- **B9** Shared rate-limit store. Options: Upstash Redis (new dependency +
  env vars, Vercel-native) or a Postgres table via Supabase (no new vendor,
  works locally through adapter). Recommendation: DB-backed, since Kiel is
  local-first right now and it keeps zero-env local dev working. Verify
  XFF handling on Vercel when deployed. This is the Dec 7 A5 item finally
  closing.
- Lows folded in: group quote rate limit; messaging booking-status gate +
  guest token via header not query string; pre-checkin arrival-window /
  one-shot guard; voucher purchase per-email velocity (CAPTCHA only if
  Kiel wants the dependency).
- Adapter: new rate-limit table (if DB route) = schema + seed + backfill
  in same commit, drift guard enforces.

Size: largest phase, 8+ files. Risk: medium. Can split B8 / B9.

## Phase F6 — Low sweep

Opportunistic, one PR, each item small:

- `rooms/route.ts` + channel routes: generic errors, no raw DB messages.
- Wire `purge_old_email_logs(90)` into an existing cron.
- Webhook stale-`received` row sweep (age threshold, reprocess or delete).
- Cron dual-credential: single source of truth, rotation revokes both.
- Scheduled-messages cron: retry email failures, distinguish dedupe from
  real insert errors.
- CRM: server-side pagination/aggregation instead of bulk PII to browser.
- CSP `unsafe-inline`: document Square requirement or move to nonces.
- Remove stale `@radix-ui/*` from `optimizePackageImports`.
- A10 legacy UUID-prefix branch: delete after confirming no code-less
  legacy rows (needs live DB check; skip until then).
- B8 yesterday check-in grace: Kiel confirms intended or removes.
- Group charge parity lows: web-payments gate, pending-hold cap,
  occupancy validation, session email match. (Arguably F2; fold here if
  F2 is already big.)

## Parked / not in this plan

- **A4 guest-token fail-closed** — existing reminder in quality plan;
  revisit with `GUEST_TOKEN_SECRET` confirmation before guest-facing.
- **npm audit** — registry blocked from VM; run from desktop or CI
  (`npm audit` step in ci.yml is a 2-line add, needs desktop-gh push for
  the workflow file — Kiel approved that route).
- **Live verifications** — Supabase grant state, applied-migration state,
  Square sandbox replay, Vercel XFF: checklist for when the live project
  matters again; no fix above depends on the answers.

## Suggested order

F1 → F2 → F3 → F4 (after Kiel's promo call) → F5 → F6.
F1 alone removes the critical and both highs. F2/F3 are the money-integrity
core. F4/F5 need Kiel decisions noted inline; everything else can proceed
without input.
