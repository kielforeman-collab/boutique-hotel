-- Audit #2 F3 (B7): concurrency-safe voucher restore + void guard.
--
-- The original restore_gift_voucher_for_booking (20261217) computed
-- restorable amounts without row locks, so concurrent restores could
-- double-count total_restored and corrupt callers' remaining-refund math.
-- It also restored balance into void vouchers, silently destroying the
-- restored value. This replacement:
--   * locks the booking's positive redemption rows FOR UPDATE,
--   * locks each referenced gift_vouchers row FOR UPDATE before computing,
--   * skips void vouchers entirely (no balance change, no reversal row,
--     not counted toward the returned total),
--   * re-applies the service-role-only grant.

CREATE OR REPLACE FUNCTION public.restore_gift_voucher_for_booking(
  p_booking_id uuid,
  p_restore_cents integer,
  p_note text DEFAULT ''
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_remaining_to_restore integer := COALESCE(p_restore_cents, 0);
  v_total_restored integer := 0;
  v_rec record;
  v_status text;
  v_already_reversed integer;
  v_restorable integer;
  v_chunk integer;
BEGIN
  IF v_remaining_to_restore <= 0 THEN
    RETURN 0;
  END IF;

  FOR v_rec IN
    SELECT id, voucher_id, amount_cents
    FROM public.gift_voucher_redemptions
    WHERE booking_id = p_booking_id
      AND amount_cents > 0
    ORDER BY created_at DESC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining_to_restore <= 0;

    SELECT status INTO v_status
    FROM public.gift_vouchers
    WHERE id = v_rec.voucher_id
    FOR UPDATE;

    -- Void (or missing) vouchers absorb nothing: skip without writing a
    -- reversal row so the caller handles the remaining credit itself.
    CONTINUE WHEN v_status IS NULL OR v_status = 'void';

    SELECT COALESCE(SUM(ABS(amount_cents)), 0)
    INTO v_already_reversed
    FROM public.gift_voucher_redemptions
    WHERE reversal_of_id = v_rec.id
      AND amount_cents < 0;

    v_restorable := GREATEST(0, v_rec.amount_cents - v_already_reversed);
    CONTINUE WHEN v_restorable <= 0;

    v_chunk := LEAST(v_remaining_to_restore, v_restorable);

    UPDATE public.gift_vouchers
    SET
      remaining_amount_cents = LEAST(initial_amount_cents, remaining_amount_cents + v_chunk),
      status = CASE WHEN status = 'redeemed' THEN 'active' ELSE status END,
      updated_at = now()
    WHERE id = v_rec.voucher_id;

    INSERT INTO public.gift_voucher_redemptions (
      voucher_id, booking_id, amount_cents, reversal_of_id, note
    )
    VALUES (
      v_rec.voucher_id, p_booking_id, -v_chunk, v_rec.id, COALESCE(p_note, '')
    );

    v_total_restored := v_total_restored + v_chunk;
    v_remaining_to_restore := v_remaining_to_restore - v_chunk;
  END LOOP;

  RETURN v_total_restored;
END;
$$;

REVOKE ALL ON FUNCTION public.restore_gift_voucher_for_booking(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_gift_voucher_for_booking(uuid, integer, text) TO service_role;
