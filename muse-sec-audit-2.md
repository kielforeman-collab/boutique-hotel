# Boutique Hotel (LuxeStay / Pender & Silk) — Fresh Security + Bug Audit #2

**Repo:** kielforeman-collab/boutique-hotel (private)
**Audit date:** 2026-12-11 (America/Vancouver)
**HEAD:** `7ed1830` (PR #9 merged) — quality plan A–E + C2–C5 complete
**Scope:** (1) regression check of all Dec 7 findings (A1–A10, B1–B8, C1–C4) against current code; (2) new-code audit of feature Phases 5 (pre-arrival check-in), 6 (waitlist), 7 (gift vouchers), 8 (guest CRM), 9 (group cart), 11 (guest messaging); (3) cross-cutting (webhook, cron auth, setup wizard, secrets, headers, deps). Read-only; nothing fixed, nothing pushed.
**Known-deferred (not re-graded):** guest-token service-role-key derivation (A2 residual / "A4 fail-closed") — Kiel deferred Dec 11 while testing locally; revisit before guest-facing/Vercel.

## Headline verdict

The Dec 7 remediation **held**: 14 of 22 findings fully fixed, 5 partially, 3 not fixed (all low), **0 regressed**. The new feature code mostly reuses the established patterns correctly (scoped guest tokens, admin-role checks, RLS deny-by-default, atomic voucher redemption). But the new money paths introduced **1 critical and 2 high** findings, all in gift vouchers / group cart, plus a cluster of medium money-integrity issues. Fix the critical before any guest-facing launch; it's a one-line migration.

**Counts (new + residual): 1 critical · 2 high · 9 medium · ~14 low/info.**

---

# A. New findings — critical / high

## A1. CRITICAL — `create_group_booking_holds` RPC is executable by anon/authenticated

- `supabase/migrations/20261221_group_bookings.sql:64-197` defines a `SECURITY DEFINER` function (`:70`, `search_path=public` correct) with **no `REVOKE`/`GRANT`** anywhere in the file, and no later migration (20261222/20261223) adds one. Every sibling RPC has the revoke (`redeem_gift_voucher`/`restore_gift_voucher_for_booking` at `20261217_gift_vouchers.sql:141-142,209-210`; all of 20261206/20261214). Verified by direct grep.
- Postgres grants `EXECUTE` to `PUBLIC` by default and Supabase PostgREST exposes public-schema functions, so anyone holding the public anon key can call it directly, bypassing the route's pricing, availability, and rate limiting. The RPC trusts all JSONB fields: arbitrary `user_id` (attach holds to a victim's account), `guest_email`, `confirmation_code`, zero `amount_total_cents`, and arbitrary `expires_at` — set it years out and `pending_payment` holds block suites indefinitely via the exclusion constraint. It cannot mint *confirmed* bookings (status/payment forced in the RPC), so impact is inventory denial + impersonation pollution, not free stays.
- Fix: migration with `REVOKE EXECUTE ON FUNCTION public.create_group_booking_holds(...) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ... TO service_role;`
- Needs-runtime-verification: live grant state (`has_function_privilege('anon', …)`) in case default privileges were altered out-of-band; as committed, this is exposed.

## A2. HIGH — Voucher purchase never verifies Square payment amount/currency before minting

- `src/app/api/gift-vouchers/purchase/route.ts:66-91` checks only `status === "COMPLETED"`, then mints for the *request's* `amountCents`. `sqPayment.amountMoney` is never read back (contrast group charge and single charge, which do). Combined with client-supplied `idempotencyKey` (schema `min(8).max(64)`, not UUID-enforced, `src/lib/types/vouchers.ts:54`), an idempotent replay of a $25 payment with a second request claiming $5,000 mints a $5,000 voucher **if** Square replays the original payment rather than erroring on parameter mismatch (needs-runtime-verification in Square sandbox). Related: replay with a known key returns the existing voucher **including its code** with no purchaser-email ownership check (`voucherService.ts:321-332` → `purchase/route.ts:105-116`), unlike the charge route's `resolveChargeIdempotency`.
- Fix: assert `amountMoney.amount === amountCents` and currency match before minting; enforce UUID idempotency keys; scope replay returns to purchaser email.

## A3. HIGH — No chargeback/refund handling for voucher purchases

- Webhook dispute handling keys off `booking_payments` only (`src/app/api/webhooks/square/route.ts:364-373`); nothing consults `gift_vouchers.square_payment_id`. Buy voucher → spend it → charge back (or dashboard-refund) the purchase, and the voucher/balance stays live. Hotel loses both legs.
- Fix: on dispute/refund events for a voucher-purchase payment, void/freeze the voucher (and flag if already redeemed).

---

# B. New findings — medium

## B1. Group charge has no idempotency pre-check or ownership scoping
`src/app/api/bookings/group/charge/route.ts` never looks up prior payments by `idempotencyKey` (single charge does, `charge/route.ts:188-238`). Holds are created before Square is called and there's no pending ledger row before charging. Crash after capture but before ledger inserts = money taken, holds expire, webhook has no `booking_payments` row to reconcile. The catch block marks bookings/group `failed` on any post-charge error with **no refund**, even if capture succeeded. Key replay against different rooms/dates allocates the original payment to new bookings with no ownership check (mitigated only by ledger-key uniqueness + exclusion constraint — see B2 for why that's silent).

## B2. Ledger inserts unchecked in both new money paths
Group: `group/charge/route.ts:422-441` ignores insert errors, confirms group, returns success + guest tokens — a failed insert leaves that suite `pending_payment` to expire while the guest was charged in full. Single-charge voucher leg: `charge/route.ts:462-473` ignores the `gift_voucher` ledger insert; on failure the $0 path still returns "confirmed" while the booking stays `pending_payment` and the voucher balance is already redeemed — guest loses voucher, room expires. Split-tender variant undercounts `amount_paid_cents`, so the voucher portion can be re-demanded at balance payment.

## B3. Fixed-amount promo multiplies per suite in group checkout; cap is check-then-act
Group charge runs pricing per suite with the same promo record (`group/charge/route.ts:202-213`); a fixed-amount promo discounts up to 4× (MAX_GROUP_SUITES) instead of once per transaction, and one group checkout consumes up to 4 `max_uses`. Compounds the B4 residual below (increment result ignored, runs after confirmation). Decide intended semantics; gate redemption on the atomic increment result.

## B4. Voucher code entropy ~30 bits for a bearer instrument
`GIFT-PS-` + 6 chars / 32-char alphabet (`voucherUtils.ts:4-13`) ≈ 1.07B codes. Validate returns balance + distinct not-found/void/redeemed errors — a clean enumeration oracle — behind a per-instance in-memory limiter keyed on spoofable `x-forwarded-for` (see B8). With ~1,000 live vouchers, ~1M distributed guesses has a good chance of one hit, and a hit is directly spendable. Lengthen suffix for new vouchers (e.g. 10 chars) and/or add global velocity controls.

## B5. Production fallback downgrades atomic redemption to racy check-then-act
`voucherService.ts:99-105`: if the redeem RPC errors "function does not exist," execution falls through to the local-dev path **even in production** — non-atomic read-check-update, no `remaining >= amount` guard, errors ignored while returning `ok:true`. `restoreGiftVouchersForBooking` falls through on *any* RPC error (`:155-169`). Fail closed in production; keep fallback strictly behind `isLocalDevMode()`.

## B6. Client rotates idempotency key on any error → double charge on retry
`GiftCardPurchaseClient.tsx:161-171` and `checkout/group/page.tsx:322-324` regenerate the key after failures, including post-capture failures (mint error, lost response). Voucher purchase is charge-then-mint with no pending-purchase record, so recovery depends on retrying with the same key — which the client discards. Keep the key until success or definitive decline.

## B7. `restore_gift_voucher_for_booking` RPC not concurrency-safe
`20261217_gift_vouchers.sql:167-203` computes restorable amounts without `FOR UPDATE`. Concurrent restores can double-count `total_restored` (balance itself is capped at face value), corrupting callers' remaining-refund math. Current callers are mostly serialized by the cancel status lock, so exploitability is limited. It also restores into `void` vouchers, silently destroying restored value.

## B8. Waitlist signup: unverified third-party enrollment + enumeration oracle, no removal path
`src/app/api/waitlist/route.ts` is fully public with no email-ownership confirmation. Anyone can enroll a victim's email; the victim later gets a "dates opened up" email they never asked for. The dedupe response (`alreadySubscribed: true` + existing row `id`, `:74-80`) leaks whether an email is waitlisted for specific dates. No unsubscribe endpoint/link exists (`unsubscribed` status is admin-set only) — CASL exposure for arguably commercial messages without consent. Mitigants: no signup confirmation email (no instant bombing), 6 req/10min/IP, DB partial unique index, Zod validation. Fix: indistinguishable success response, signed unsubscribe link in alert email, consider double opt-in.

## B9. Rate limiter still per-instance in-memory, keyed on spoofable XFF (Dec 7 A5, now load-bearing)
`src/lib/security.ts:53-86` unchanged. It now also guards voucher validate/purchase, waitlist, pre-checkin, and messaging, so its weakness caps the value of those limits. Needs-runtime-verification: whether Vercel overwrites client-supplied `x-forwarded-for` for this deployment. Move to a shared store (Upstash/DB) before guest-facing launch.

---

# C. Low / info (new + residual)

- **Admin override refund never restores voucher value** (`bookingAction.ts:247-339`): no cash double-dip, but voucher portion is neither refunded nor restored; guest loses it. Cancel/reschedule handle it correctly.
- **Cancel restores voucher before card**, so retained deposits effectively come out of the card leg and guest keeps voucher credit — policy choice, confirm intended.
- **Group charge skips single-charge checks:** no `enable_web_payments_sdk` gate (also absent in voucher purchase — admin disabling web payments doesn't stop these), no pending-hold cap, no occupancy validation, session `userId` attached without email match.
- **Group quote has no rate limit** — unlimited promo-validity oracle + pricing scraping. Group charge has no voucher/add-on support (feature gap; confirm UI doesn't promise either).
- **Voucher purchase is an unauthenticated card-testing surface:** public, 8/10min/IP in-memory, arbitrary recipient, no CAPTCHA/per-email velocity. Code returned to purchaser even when recipient ≠ purchaser (purchaser can spend first); purchaser gets no receipt copy. No voucher expiry column — perpetual liability; confirm intended/policy-compliant.
- **Charge-decline voucher restore failure is log-only** (`charge/route.ts:651-668`): redeemed balance simply lost.
- **Guest token in messages GET query string** (`messages/route.ts:122`) — lands in logs/history; booking-scoped, 7-day TTL. Use a header.
- **Messaging has no booking-status gate:** cancelled/long-past guests can keep posting; lookup mints fresh tokens indefinitely. Inbox spam only (no staff email on guest posts).
- **Pre-checkin:** no arrival-window/one-shot guard; repeat submissions overwrite plate/preferences and reset `house_rules_accepted_at`. Token-holder only — data-integrity, not security.
- **Cron auth accepts two independent credentials** (`CRON_SECRET` env or Vault token hash, `channelService.ts:153-171`): rotating one doesn't revoke the other. Otherwise fail-closed + timing-safe.
- **Scheduled-messages cron:** email failure after insert is never retried; any insert error treated as dedupe, masking real DB errors.
- **Manual waitlist alert ignores entry status/availability** (`waitlistService.ts:158-227`): admin can re-mail unsubscribed entries. Admin-only.
- **CRM page ships bulk PII to browser:** up to 2,000 bookings + 1,000 profiles (incl. allergy-adjacent `preferences_notes`) to a client component. Admin-gated; blast-radius concern only. No export path exists.
- **Error leakage residual (Dec 7 A6):** named routes fixed, but public `src/app/api/rooms/route.ts:48,136,200` still returns raw DB `error.message` unauthenticated; channel routes likewise behind API-key auth. Admin actions return raw messages to admins (info).
- **email_logs purge is dead code (A9 residual):** `html_body` no longer stored, but `purge_old_email_logs(90)` has no caller/cron; metadata + any pre-fix HTML rows accumulate.
- **UUID-prefix lookup narrowed (A10 residual):** 8-char prefix only for legacy rows without confirmation codes; full UUID still accepted (fine). Delete branch once legacy rows backfilled.
- **CSP `unsafe-inline` unchanged (A7)** in production scripts/styles, undocumented. Possibly Square-required; document or nonce.
- **Yesterday check-in grace unchanged (B8)** — commented intentional, never confirmed by Kiel.
- **Webhook stale-`received` row (B1 residual):** hard crash between claim and catch leaves a `received` row; Square retry returns duplicate without reprocessing. Needs a stale-row sweep.
- **Setup bootstrap:** `writeLocalEnvFromSetupGui` has no admin check by design, gated by `NODE_ENV=development` + loopback Host + env-unconfigured (`setupAction.ts:688+`). Host header is the only loopback proof — DNS-rebinding against a dev server is the residual; low.
- **Stale config:** `next.config.ts` `optimizePackageImports` still lists removed `@radix-ui/*` packages (harmless). CSP `img-src https:` is broad.
- **CRM quirks (info):** net spend computed correctly; cancelled/no-show retained amounts count toward lifetime spend/VIP; currencies summed ignoring per-booking currency (single-currency property — cosmetic).
- **Inquiry subject** includes unescaped guest name (`inquiries/route.ts:82`) — Resend API JSON, not raw headers; cosmetic at most.

---

# D. Regression check — Dec 7 findings vs current code

**14 FIXED · 5 PARTIALLY FIXED · 3 NOT FIXED · 0 REGRESSED**

| # | Verdict | Evidence |
|---|---|---|
| A1 First-signup admin | FIXED | `20261214_security_hardening.sql:7-25` trigger always `role='user'`; `promote_user_to_admin` service-role only. Setup installer concatenates migrations sorted, so fresh installs get the fixed trigger. (Operability: promotion documented only in migration comment.) |
| A2 Guest-token secret | PARTIALLY (known-deferred) | Anon-key + production hardcoded fallbacks gone; hardcoded literal only in explicit local-dev mode; throws with no secret. Service-role derivation remains — Kiel-deferred. `GUEST_TOKEN_SECRET` documented in `.env.example` + README. |
| A3 Lookup full-table scan | FIXED | Indexed `confirmation_code` query, email-scoped fallback `limit(50)`, `getUserById` (`lookup/route.ts:82-128`). |
| A4 Charge idempotency ownership | FIXED | `paymentUtils.ts:57-70` `reject-foreign`; enforced `charge/route.ts:202-218`. |
| A5 In-memory rate limiter | NOT FIXED | See B9 above. |
| A6 Error leakage | PARTIALLY | Named routes + `formatSquareError` fixed; `rooms/route.ts` + channel routes still raw. |
| A7 CSP unsafe-inline | NOT FIXED | `next.config.ts:7-8` unchanged, undocumented. |
| A8 Hardcoded Supabase ref | FIXED | `*.supabase.co` wildcard, pathname-scoped. |
| A9 email_logs retention | PARTIALLY | HTML no longer stored; purge RPC never called. |
| A10 UUID-prefix lookup | PARTIALLY | Prefix only for legacy code-less rows. |
| B1 Webhook ordering | FIXED | `received` → `processed` after handling; catch deletes row for retry. Stale-row residual noted. |
| B2 Stranded `cancelling` | FIXED | Admin recovery panel (Finalize/Restore with availability re-check). Manual, no timed job — acceptable. |
| B3 Reschedule credit | FIXED | Auto-refund voucher-first then Square; response reports pending credit. No admin queue for pending credits. |
| B4 Promo race | PARTIALLY | Atomic conditional increment RPC exists and is called, but boolean result ignored and runs after confirmation — concurrent bookings both get discount, one increment no-ops. RPC-error fallback reopens read-modify-write. See B3. |
| B5 Pending-hold duplicate | FIXED | `reject-pending` → 409 (`paymentUtils.ts:82-84`). |
| B6 Pre-stay verified reviews | FIXED | Verified only `checked_out` (`reviewUtils.ts:6-10`); pre-check-in submissions rejected. |
| B7 Confirmation email double-send | FIXED | Atomic claim `UPDATE … WHERE confirmation_email_sent_at IS NULL` (`bookingLedger.ts:144-167`). |
| B8 Yesterday grace | NOT FIXED | Unchanged, commented intentional. |
| C1 README/NextAuth/package | FIXED | Badge corrected, `pender-and-silk-hotel` v1.0.0, no next-auth anywhere. |
| C2 CI + crons | FIXED | `ci.yml` (drift guard → test → tsc → lint → build); 4 Vercel crons. |
| C3 Dead code/dep | FIXED | `src/lib/supabase.ts` + `babel-plugin-react-compiler` gone. |
| C4 Screenshots in public/ | FIXED | `public/` now 988 KB total. |

---

# E. Verified good (new code)

- **Atomic voucher redemption:** single conditional `UPDATE … WHERE status='active' AND remaining >= amount` + ledger insert in one transaction, service-role only. No TOCTOU on the RPC path. $0-total path is not a bypass: server-recomputed totals, same hold→redeem→ledger→rollup path, requires redeemed > 0. Client totals never trusted in single/group/quote; integer-cent throughout; group allocation penny-exact.
- **Group holds atomicity via route:** one RPC transaction; exclusion failure rolls back all, 409, no charge. Per-allocation refund caps prevent cross-suite over-refund.
- **RLS on all new tables** (`gift_vouchers`, `gift_voucher_redemptions`, `booking_groups`, `availability_waitlist`, `guest_profiles`, `booking_messages`, `message_templates`): admin-only or deny-by-default; no anon/authenticated read of codes, balances, or PII.
- **Pre-checkin + messaging authz:** token verified against that booking's ID + stored email, HMAC + `timingSafeEqual` + expiry; `sender_role` derived server-side (guest can't impersonate staff); Zod caps; message bodies render as React text; template substitution is whitelist-only, no re-scan injection.
- **Waitlist notify:** FIFO one-at-a-time, availability re-checked, atomic claim prevents stampede/double-notify.
- **Cron auth:** fail-closed when unconfigured, timing-safe digest compare, `vercel.json` paths match; pre-arrival cron claims/releases atomically for retry.
- **Admin actions:** every new exported action independently `requireAdmin()`; admin pages redirect non-admins; setup actions admin-gated (bootstrap exception noted).
- **Cross-cutting:** no hardcoded secrets (grep clean); `dangerouslySetInnerHTML` only JSON-LD ×2; no `eval`/`new Function`; zero `console.*` outside logger/tests; headers (HSTS preload, frame, nosniff) intact; inquiries route rate-limited + Zod + HTML-escaped + generic errors.

---

# F. Verification performed

| Check | Result |
|---|---|
| `npm test` | **70/70 pass** |
| `npx tsc --noEmit` | Clean |
| `npm run lint` | Clean |
| `npm run check:adapter-drift` | In sync (26 tables, 3 emulated RPCs, 2 fallbacks) |
| `npm audit` | **Registry unreachable** — 403 `policy_denied` from this environment; dependency CVEs not checked. Deps are current majors (Next 16.5, React 19.3.1, supabase-js 2.120, square 46.1, zod 4.6.7). |
| Secret / XSS greps | Clean (see §E) |

**Not verified (no live access):** live Supabase grant state for A1 and whether migrations 20261214/20261220 are applied to the live project; Square idempotent-replay parameter-mismatch behaviour (A2); Vercel `x-forwarded-for` handling (B9); whether `GUEST_TOKEN_SECRET`/`CRON_SECRET` are set in production; pre-fix `email_logs.html_body` rows; legacy code-less booking count.

---

# G. Recommended fix order

1. **A1** — one-line migration revoking public EXECUTE on `create_group_booking_holds`. Before anything guest-facing.
2. **A2 + A3** — assert Square amount/currency before minting; void vouchers on purchase dispute/refund.
3. **B1 + B2 + B6** — group/voucher money-path integrity: pending ledger before charge, checked inserts, refund-on-post-charge-failure, client keeps idempotency key until definitive outcome.
4. **B5 + B7** — fail closed in production (no racy fallback); `FOR UPDATE` in restore RPC.
5. **B3** — promo semantics decision (once-per-order vs per-suite) + gate on atomic increment result (closes B4 residual too).
6. **B8 + B4 + B9** — waitlist indistinguishable response + unsubscribe; longer voucher codes; shared rate-limit store. (B9 underpins the others.)
7. **Lows** as opportunistic cleanup; A4 guest-token fail-closed remains parked per Kiel until Vercel/guest-facing.
