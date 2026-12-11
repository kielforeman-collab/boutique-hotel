-- Audit #2 Phase F1: critical + highs (A1, A2, A3).
-- Idempotent: safe to re-run; setup installer concatenates migrations in
-- filename order for fresh installs.

-- A1 (CRITICAL): create_group_booking_holds was defined in
-- 20261221_group_bookings.sql with no REVOKE/GRANT, so Postgres' default
-- PUBLIC EXECUTE left this SECURITY DEFINER function callable by anyone
-- holding the public anon key via PostgREST (arbitrary expires_at/user_id
-- inventory-blocking holds). Match every sibling RPC: service_role only.
REVOKE ALL ON FUNCTION public.create_group_booking_holds(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_group_booking_holds(jsonb, jsonb)
  TO service_role;

-- A2: voucher purchase idempotency. The purchase route pre-checks by
-- idempotency_key and inserts a 'pending' row before Square capture, so
-- replays are scoped to the purchaser and crash-after-capture cannot
-- orphan a payment. Unique partial index: admin-issued vouchers and
-- pre-F1 rows keep NULL.
ALTER TABLE public.gift_vouchers
  ADD COLUMN IF NOT EXISTS idempotency_key text;

CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_vouchers_idempotency_key
  ON public.gift_vouchers (idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- A3: chargeback/refund flagging. On a refunded/disputed voucher purchase
-- the webhook voids the voucher; if it was already (partially) redeemed,
-- dispute_flagged_at/dispute_note record it for admin follow-up instead
-- of silently editing booking ledgers.
ALTER TABLE public.gift_vouchers
  ADD COLUMN IF NOT EXISTS dispute_flagged_at timestamptz;

ALTER TABLE public.gift_vouchers
  ADD COLUMN IF NOT EXISTS dispute_note text NOT NULL DEFAULT '';

-- Webhook looks vouchers up by Square payment id on refund/dispute events.
CREATE INDEX IF NOT EXISTS idx_gift_vouchers_square_payment_id
  ON public.gift_vouchers (square_payment_id)
  WHERE square_payment_id IS NOT NULL;
