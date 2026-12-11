-- Audit #2 F4 (B3 + Dec 7 B4 residual): atomic promo slot claim/release.
--
-- Promo usage was incremented after confirmation with the boolean result
-- ignored, so two concurrent bookings could both take the last max_uses
-- slot (and a group checkout consumed one slot per suite). Charge routes
-- now claim the slot via increment_promo_code_usage (20261214) BEFORE
-- Square capture and gate on its boolean; this migration adds the
-- matching release used when capture fails/declines or a compensating
-- refund lands, plus the booking marker that prevents the ledger rollup
-- from double-counting a slot already claimed at charge time.

CREATE OR REPLACE FUNCTION public.decrement_promo_code_usage(p_promo_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated_id uuid;
BEGIN
  UPDATE public.promo_codes
  SET times_used = GREATEST(0, times_used - 1)
  WHERE id = p_promo_id
    AND times_used > 0
  RETURNING id INTO v_updated_id;

  RETURN v_updated_id IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_promo_code_usage(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_promo_code_usage(uuid) TO service_role;

-- Set by charge routes when the promo slot was claimed before capture.
-- The ledger rollup only counts usage for promo bookings without this
-- marker (checkout-link confirmations, legacy bookings).
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS promo_claimed_at timestamptz;
