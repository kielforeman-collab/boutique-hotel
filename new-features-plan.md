# Pender & Silk — New Features Roadmap Plan

> Future expansion plan for the Pender & Silk Boutique Hotel booking engine and Operations PMS.
> All planned features follow the existing architecture: Next.js App Router, zero required environment variables (100% GUI/Vault-configurable via `/admin/settings`), dual Supabase + Local Dev Mode compatibility (`src/lib/localSupabaseAdapter.ts`), integer-cent CAD Square accounting, and Pender & Silk Google Stitch Material 3 design tokens.

---

## Priority Overview

| Phase | Feature | Category | Primary User Value |
| :--- | :--- | :--- | :--- |
| **Phase 5** | Digital Pre-Arrival Check-In | Guest Experience | Faster lobby arrival; surfaces preferences & valet plates on `/admin/housekeeping` |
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
- Composite index on `(room_id, status, check_in, check_out)` + Admin RLS.

### API, Triggers & UI Touchpoints
- **API:** `POST /api/waitlist` (rate-limited, deduplicates by `room_id + guest_email + check_in + check_out`).
- **Auto-Trigger:** Inside `cancelBooking` (`src/lib/services/bookingAction.ts`) and `transitionBookingStatus` (`no_show`), query active waitlist entries overlapping the freed dates, verify full-range availability via `checkSuiteAvailability`, dispatch a branded **"Your Dates Opened Up"** email via `dispatchTransactionalEmail` with a pre-filled `/checkout/[roomId]?checkIn=...&checkOut=...` link, and mark status `'notified'`.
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
- Create `public.gift_voucher_redemptions` ledger (`voucher_id`, `booking_id`, `amount_cents`, `created_at`) for atomic balance tracking and refund reversal.

### API & UI Touchpoints
- **Storefront:** `/gift-cards` page with preset denominations (`CA$150`, `CA$250`, `CA$500`, custom) + recipient message + Square Web Payments SDK / Hosted Checkout.
- **Checkout Integration:** Extend `src/lib/services/revenueUtils.ts` and `/api/payments/square/charge` to validate and apply a gift voucher code alongside or instead of promo codes, deducting `remaining_amount_cents` atomically on booking confirmation (and allowing `$0` Square bypass when a voucher covers 100% of the stay!).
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
  - `preferences_notes text NOT NULL DEFAULT ''` (allergies, favourite floor, celebration dates)
  - `created_at timestamptz NOT NULL DEFAULT now()`
  - `updated_at timestamptz NOT NULL DEFAULT now()`

### Pure Aggregation & UI Touchpoints
- **Utility:** `src/lib/services/guestCrmUtils.ts` (unit-tested) aggregating `bookings` + `guest_profiles` by normalized email to calculate total completed stays, upcoming stays, lifetime net spend (CAD), cancellation count, and most-booked suite.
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

### UI & Payment Flow
- Add a lightweight client **Stay Cart** drawer (`StayCartContext`) allowing guests on `/rooms` and `/rooms/[id]` (including a 1-click **"Book Both Adjoining Suites"** button on connected suites) to bundle 2–4 suites for shared dates.
- Single Square Order listing each suite as its own itemized line group, creating atomic `bookings` holds linked by `booking_group_id` (rolling back all holds if any suite fails the Postgres `btree_gist` overlap check).

---

## Phase 10: Multi-Language Storefront (`EN` / `FR` / `繁體中文`)

### Goals
Deliver native English, Canadian French (`fr-CA`), and Traditional Chinese (`zh-Hant`) across the guest storefront—matching Pender & Silk's Vancouver Chinatown identity.

### Architecture
- Cookie-based locale preference (`ps_locale` = `'en' | 'fr' | 'zh-Hant'`, defaulting to `'en'`, switchable via a compact header/footer selector without breaking existing URLs or SEO canonicals).
- Typed dictionary modules under `src/lib/i18n/` (`en.ts`, `fr.ts`, `zh-Hant.ts`) with a lightweight `getDictionary(locale)` helper usable in both Server and Client Components.
- Optional localized suite content columns (`translations jsonb DEFAULT '{}'`) on `rooms` editable from `/admin/rooms/[id]/edit`.

---

## Verification Standards for Every Phase
Before committing any phase to `main`:
1. Pure domain logic lives in `*Utils.ts` with relative `.ts` imports and dedicated Node 22 native tests (`npm test`).
2. Every new table/column has an idempotent migration in `supabase/migrations/` and matching fallback seed/backfill in `src/lib/localSupabaseAdapter.ts`.
3. Zero ESLint errors, zero TypeScript errors (`npx tsc --noEmit`), and clean production compilation (`npm run build`).
