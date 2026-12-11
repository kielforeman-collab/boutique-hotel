-- Audit #2 F2 (B1/B2): make group-charge ledger rows actually writable.
--
-- booking_payments.idempotency_key was UUID, but group charge writes
-- per-suite leg keys "<uuid>:<index>" — every group ledger insert failed
-- with invalid-UUID and the error was unchecked (audit #2 B2), so group
-- stays confirmed with no ledger rows at all. Widen to text (unique
-- constraint retained); single-charge UUID keys are unaffected.
ALTER TABLE public.booking_payments
  ALTER COLUMN idempotency_key TYPE text USING idempotency_key::text;

-- Group suites share one Square order id across ledger rows, same as the
-- payment id (fixed in 20261221). Replace the blanket unique constraint
-- with a per-booking partial unique index.
ALTER TABLE public.booking_payments
  DROP CONSTRAINT IF EXISTS booking_payments_square_order_id_key;

CREATE UNIQUE INDEX IF NOT EXISTS booking_payments_booking_square_order_unique_idx
  ON public.booking_payments (booking_id, square_order_id)
  WHERE square_order_id IS NOT NULL;

-- A suite's allocated share of a group charge can legitimately be 0
-- (e.g. promo covers that suite); pending ledger rows are now inserted
-- before capture for every suite. Relax amount_cents > 0 to >= 0.
DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT conname INTO v_conname
  FROM pg_constraint
  WHERE conrelid = 'public.booking_payments'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%amount_cents > 0%';
  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.booking_payments DROP CONSTRAINT %I', v_conname);
  END IF;
END $$;

ALTER TABLE public.booking_payments
  DROP CONSTRAINT IF EXISTS booking_payments_amount_cents_check;

ALTER TABLE public.booking_payments
  ADD CONSTRAINT booking_payments_amount_cents_check
  CHECK (amount_cents >= 0);
