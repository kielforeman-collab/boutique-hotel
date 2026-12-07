# Pender & Silk — New Features Roadmap Plan

> Future expansion plan for the Pender & Silk Boutique Hotel booking engine and Operations PMS.
> All planned features follow the existing architecture: Next.js App Router, zero required environment variables (100% GUI/Vault-configurable via `/admin/settings`), dual Supabase + Local Dev Mode compatibility (`src/lib/localSupabaseAdapter.ts`), integer-cent CAD Square accounting, and Pender & Silk Google Stitch Material 3 design tokens.

---

## Priority Overview

| Phase | Feature | Category | Primary User Value |
| :--- | :--- | :--- | :--- |
| **Phase 5** | Digital Pre-Arrival Check-In | Guest Experience | Faster lobby arrival; surfaces preferences & valet plates on `/admin/housekeeping` |
| **Phase 5B** | Automated Cleaner Turnover Alerts | Operations Automation | Auto-notifies cleaners on checkout, back-to-back turnarounds, and daily morning digest |
| **Phase 6** | Sold-Out Date Waitlist Alerts | Conversion Recovery | Captures high-intent guests on booked-out dates and auto-notifies on cancellation |
| **Phase 7** | Digital Gift Cards / Stay Vouchers (`/gift-cards`) | Direct Revenue | High-margin prepaid Square gift certificates with partial-balance redemption |
| **Phase 8** | Guest CRM & VIP Directory (`/admin/guests`) | Repeat Hospitality | Unified repeat-guest profiles, lifetime spend, VIP tags, and stay preferences |
| **Phase 9** | Multi-Suite / Adjoining Suite Group Cart | Revenue Expansion | Single-transaction checkout for 2+ suites or `room_connections` adjoining suites |
| **Phase 10** | Multi-Language Storefront (`EN` / `FR` / `繁體中文`) | International Reach | Canadian bilingual French + Traditional Chinese heritage storefront experience |

---

## Phase 5: Digital Pre-Arrival Check-In

### Goals
Allow confirmed guests to complete pre-arrival preferences before arriving at 142 East Pender Street so the front desk and housekeeping team prepare the suite ahead of time.

### Schema (`supabase/migrations/YYYYMMDD_pre_arrival_checkin.sql`)
- Add columns to `public.bookings`:
  - `pre_checkin_completed_at timestamptz`
  - `valet_vehicle_plate text NOT NULL DEFAULT ''`
  - `pillow_preference text NOT NULL DEFAULT ''` (`'feather' | 'hypoallergenic' | 'firm' | 'soft'`)
  - `welcome_beverage text NOT NULL DEFAULT ''` (`'wuyi_oolong' | 'okanagan_white' | 'sparkling_water' | 'none'`)
  - `house_rules_accepted_at timestamptz`
  - `pre_checkin_notes text NOT NULL DEFAULT ''`

### API & UI Touchpoints
- **API:** `POST /api/bookings/pre-checkin` — authorized via HMAC `guestToken` or signed-in booking owner; validates with Zod; updates booking pre-arrival columns and revalidates `/admin/housekeeping` and `/admin/bookings`.
- **Guest UI:** Add `PreArrivalCheckInPanel` inside `src/app/manage-booking/page.tsx` for confirmed upcoming stays (includes ETA update, valet plate, pillow & welcome beverage picker, and digital house-rules checkbox).
- **PMS UI:** Surface a **"Pre-Checked In"** badge, pillow/tea prep chips, and valet plate inside `src/components/admin/AdminHousekeepingClient.tsx` and `src/components/admin/AdminBookingsClient.tsx`.
- **Tests:** Zod validation and authorization checks in `src/lib/services/__tests__/`.
- **Security & Scheduling Safeguards:** Treat valet plate and stay preferences as guest PII (admin-only RLS; never exposed in public endpoints). Schedule automated T-48h pre-arrival email triggers via `vercel.json` cron (`CRON_SECRET`-authenticated) rather than relying solely on manual front-desk sends.

---

## Phase 5B: Automated Cleaner Turnover Alerts

### Goals
Automatically alert housekeeping staff the moment a suite needs cleaning—on guest check-out, urgent same-day back-to-back turnovers, manual dirty flags, and a scheduled morning turnover digest—so rooms are turned around on time without front-desk chasing.

### Schema (`supabase/migrations/YYYYMMDD_cleaner_notifications.sql`)
- Add columns to `public.hotel_settings`:
  - `housekeeping_notify_emails text NOT NULL DEFAULT ''` (comma-separated cleaner/supervisor email list configurable in `/admin/settings`)
  - `housekeeping_notify_on_checkout boolean NOT NULL DEFAULT true`
  - `housekeeping_daily_digest_enabled boolean NOT NULL DEFAULT true`
- Add columns to `public.rooms`:
  - `assigned_cleaner_email text NOT NULL DEFAULT ''` (optional per-suite override; falls back to `hotel_settings.housekeeping_notify_emails`)
  - `last_cleaning_alert_at timestamptz` (cooldown/dedupe guard against repeated toggle spam)

### Triggers, API & UI Touchpoints
- **Real-Time Checkout Trigger:** Inside `transitionBookingStatus` (`src/lib/services/adminCalendarAction.ts`) when a stay transitions to `checked_out` (and marks `housekeeping_status = 'dirty'`), check whether another confirmed stay arrives today (`back-to-back` urgency) and automatically dispatch a turnover email via `dispatchTransactionalEmail`.
- **Scheduled Morning Digest (Cron):** Add `GET /api/housekeeping/daily-digest` (protected by `CRON_SECRET` via `vercel.json` at 08:00 hotel time) emailing a single prioritized list of today's departures, already-dirty suites, same-day turnarounds, and suite prep notes (guest count, crib/pillow/tea prep).
- **Email Templates:** Add `buildCleanerTurnoverEmail` and `buildDailyHousekeepingDigestEmail` in `src/lib/services/emailUtils.ts` (escaped HTML, clear suite name/floor, urgency badge, next check-in time).
- **One-Tap Cleaner Ready Action (Optional):** Include a short-lived HMAC-signed link (24h TTL) so the cleaner can tap **"Mark Suite Ready for Inspection"** directly from their phone without needing an Admin PMS login (transitions `dirty → inspecting`).
- **Admin UI:** Configure cleaner recipient emails and toggles in `/admin/settings`; show last-alerted timestamp and a manual **"Notify Cleaner"** button per suite in `src/components/admin/AdminHousekeepingClient.tsx`.
- **Security & Privacy Safeguards:** Minimize guest PII in cleaner emails (include suite name, arrival time, guest count, and bedding/prep notes—never guest email, phone, or payment details). Enforce a short cooldown on `last_cleaning_alert_at` to prevent duplicate alert storms; note Resend live delivery must be configured in `/admin/settings` for outbound emails.

---

## Phase 6: Sold-Out Date Waitlist Alerts

### Goals
Recover bookings when a guest selects unavailable dates on `/rooms/[id]` or `/checkout/[id]` by automatically emailing waitlisted guests if an overlapping reservation is cancelled.

### Schema (`supabase/migrations/YYYYMMDD_waitlist_alerts.sql`)
- Create `public.availability_waitlist`:
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `room_id uuid NOT NULL REFERENCES public.rooms(id) ON DELETE CASCADE`
  - `guest_name text NOT NULL`
  - `guest_email text NOT NULL`
  - `check_in date NOT NULL`
  - `check_out date NOT NULL`
  - `status text NOT NULL DEFAULT 'active'` (`'active' | 'notified' | 'expired' | 'unsubscribed'`)
  - `notified_at timestamptz`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- Unique partial index on `(room_id, lower(guest_email), check_in, check_out) WHERE status = 'active'` to enforce real DB-level deduplication, plus composite index on `(room_id, status, check_in, check_out)` and Admin RLS.

### API, Triggers & UI Touchpoints
- **API:** `POST /api/waitlist` (rate-limited, deduplicates cleanly against the unique index).
- **Auto-Trigger:** Inside `cancelBooking` (`src/lib/services/bookingAction.ts`) and `transitionBookingStatus` (`no_show`), query active waitlist entries overlapping the freed dates in FIFO (`created_at ASC`) order, verify full-range availability via `checkSuiteAvailability`, and **notify one guest at a time** (with a short exclusive hold or staggered follow-up window) rather than blasting all waitlisters simultaneously to avoid checkout stampedes. Note: Resend delivery mode must be enabled in `/admin/settings` for live email alerts (not `outbox_only`).
- **Guest UI:** When `dateError` reports unavailability on `/rooms/[id]` or `/checkout/[id]`, render a compact **"Notify Me If Available"** inline form.
- **Admin UI:** Add a **Waitlist** tab inside `/admin/inquiries` (or `/admin/calendar`) showing active demand signals by suite and dates.

---

## Phase 7: Digital Gift Cards / Stay Vouchers (`/gift-cards`)

### Goals
Enable direct sales of prepaid Pender & Silk stay vouchers via Square with email delivery and partial-balance redemption at checkout.

### Schema (`supabase/migrations/YYYYMMDD_gift_vouchers.sql`)
- Create `public.gift_vouchers`:
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `code text UNIQUE NOT NULL` (e.g. `GIFT-PS-XXXXXX`)
  - `initial_amount_cents integer NOT NULL CHECK (initial_amount_cents >= 2500)`
  - `remaining_amount_cents integer NOT NULL CHECK (remaining_amount_cents >= 0)`
  - `currency text NOT NULL DEFAULT 'CAD'`
  - `purchaser_name text NOT NULL`
  - `purchaser_email text NOT NULL`
  - `recipient_name text NOT NULL`
  - `recipient_email text NOT NULL`
  - `personal_message text NOT NULL DEFAULT ''`
  - `square_payment_id text`
  - `status text NOT NULL DEFAULT 'active'` (`'pending' | 'active' | 'redeemed' | 'void'`)
  - `created_at timestamptz NOT NULL DEFAULT now()`
- Create `public.gift_voucher_redemptions` ledger (`voucher_id`, `booking_id`, `amount_cents`, `reversal_of_id`, `created_at`) for atomic balance tracking and refund reversal.

### API, Ledger Integrity & UI Touchpoints
- **Storefront:** `/gift-cards` page with preset denominations (`CA$150`, `CA$250`, `CA$500`, custom) + recipient message + Square Web Payments SDK / Hosted Checkout.
- **Atomic Redemption & Reversal (Required Safeguards):**
  - Rate-limit voucher lookup/validation endpoints identically to `/api/bookings/lookup`.
  - Deduct balance exclusively via an atomic Postgres RPC (`UPDATE gift_vouchers SET remaining_amount_cents = remaining_amount_cents - p_amount WHERE id = p_id AND status = 'active' AND remaining_amount_cents >= p_amount RETURNING remaining_amount_cents`) to eliminate TOCTOU double-spend races.
  - Route `$0` full-voucher-covered checkouts through the **exact same booking-hold + `booking_payments` ledger pipeline** (with `method = 'gift_voucher'`) so availability constraints, rollups, and folios never drift.
  - On cancellation or reschedule credit reversal, restore voucher-paid portions back to `gift_vouchers.remaining_amount_cents` (logged in `gift_voucher_redemptions`) rather than refunding cash to Square.
- **Email:** Add `buildGiftVoucherEmail` in `src/lib/services/emailUtils.ts`.
- **Admin UI:** Add a **Gift Vouchers** tab in `/admin/pricing` to view issued balances, void vouchers, or issue complimentary VIP vouchers.

---

## Phase 8: Guest CRM & VIP Directory (`/admin/guests`)

### Goals
Give the front desk a single view of returning guests, lifetime revenue, stay history, and hospitality preferences.

### Schema (`supabase/migrations/YYYYMMDD_guest_crm.sql`)
- Create `public.guest_profiles`:
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `email text UNIQUE NOT NULL` (lowercased)
  - `full_name text NOT NULL DEFAULT ''`
  - `phone text NOT NULL DEFAULT ''`
  - `vip_tier text NOT NULL DEFAULT 'standard'` (`'standard' | 'returning' | 'vip'`)
  - `preferences_notes text NOT NULL DEFAULT ''` (allergies, favourite floor, celebration dates — treated as sensitive PII with strict admin-only RLS and no unauthenticated export)
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`

### Pure Aggregation & UI Touchpoints
- **Utility:** `src/lib/services/guestCrmUtils.ts` (unit-tested) aggregating `bookings` + `guest_profiles` by normalized email to calculate total completed stays, upcoming stays, **lifetime net spend** (`SUM(amount_paid_cents - amount_refunded_cents)` in CAD, never gross), cancellation count, and most-booked suite.
- **Admin Page:** `/admin/guests` (added to `AdminSidebar.tsx`) with search, VIP filter pills, inline preference/VIP-tier editing, and quick drill-down into past folios and reservations.

---

## Phase 9: Multi-Suite / Adjoining Suite Group Cart

### Goals
Allow families and small groups to reserve multiple suites—especially suites linked via `room_connections` ("Connecting interior door")—in a single checkout and Square payment.

### Schema (`supabase/migrations/YYYYMMDD_group_bookings.sql`)
- Create `public.booking_groups`:
  - `id uuid PRIMARY KEY DEFAULT gen_random_uuid()`
  - `group_code text UNIQUE NOT NULL` (e.g. `GRP-PS-XXXXXX`)
  - `primary_guest_name text NOT NULL`
  - `primary_guest_email text NOT NULL`
  - `total_cents integer NOT NULL`
  - `created_at timestamptz NOT NULL DEFAULT now()`
- Add `booking_group_id uuid REFERENCES public.booking_groups(id) ON DELETE SET NULL` to `public.bookings`.

### UI, Transactional Holds & Payment Allocation Flow
- Add a lightweight client **Stay Cart** drawer (`StayCartContext`) allowing guests on `/rooms` and `/rooms/[id]` (including a 1-click **"Book Both Adjoining Suites"** button on connected suites) to bundle 2–4 suites for shared dates.
- **Atomic Hold & Payment Allocation (Required Design Before Implementation):**
  - Acquire all suite holds inside a single Postgres transaction RPC (`create_group_booking_holds`) so an exclusion-constraint (`23P01`) failure on any suite rolls back the entire group atomically rather than relying on best-effort cleanup.
  - Define an explicit `booking_payments` allocation model (proportional per-suite ledger rows linked by a shared `square_payment_id` + `booking_group_id`) so partial single-suite cancellations, Square refunds, and `recomputeBookingRollup` remain accurate penny-for-penny.
  - Specify upfront whether promo codes apply group-wide (prorated across suites) and ensure stay add-ons remain attached per suite.

---

## Phase 10: Multi-Language Storefront (`EN` / `FR` / `繁體中文`)

### Goals
Deliver native English, Canadian French (`fr-CA`), and Traditional Chinese (`zh-Hant`) across the guest storefront—matching Pender & Silk's Vancouver Chinatown identity.

### Architecture
- **SEO-First Locale Routing:** Use locale-prefixed App Router routes (`/fr/...`, `/zh-Hant/...`, with English canonical at `/...`) plus `alternates.languages` (`hreflang="en-CA"`, `hreflang="fr-CA"`, `hreflang="zh-Hant"`, `x-default`) so search engines index translated pages natively; pair with an optional `ps_locale` cookie only for remembering a returning visitor's switcher choice.
- Typed dictionary modules under `src/lib/i18n/` (`en.ts`, `fr.ts`, `zh-Hant.ts`) with a lightweight `getDictionary(locale)` helper usable in both Server and Client Components, and locale-aware `Intl.NumberFormat` / `Intl.DateTimeFormat` formatting.
- Explicitly scope v1 to public storefront pages (Home, Suites, Suite Detail, Guide, Policies, Contact); keep Admin PMS, Square error responses, and transactional emails in English until localized email templates are added.
- Optional localized suite content columns (`translations jsonb DEFAULT '{}'`) on `rooms` editable from `/admin/rooms/[id]/edit`.

---

## Verification Standards for Every Phase
Before committing any phase to `main`:
1. Pure domain logic lives in `*Utils.ts` with relative `.ts` imports and dedicated Node 22 native tests (`npm test`).
2. Every new table/column has an idempotent migration in `supabase/migrations/` and matching fallback seed/backfill in `src/lib/localSupabaseAdapter.ts` (consider refactoring `localSupabaseAdapter.ts` into smaller domain seed modules as phases grow).
3. Zero ESLint errors, zero TypeScript errors (`npx tsc --noEmit`), and clean production compilation (`npm run build`), enforced automatically by `.github/workflows/ci.yml`.
