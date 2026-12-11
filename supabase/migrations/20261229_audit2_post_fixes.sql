-- Post-Audit #2 follow-up fixes:
-- 1. Persist `promo_claimed_at` inside create_group_booking_holds so
--    recomputeBookingRollup does not double-count promo max_uses on
--    group bookings in Postgres (previously silently dropped from JSONB).
-- 2. Re-apply strict service_role-only EXECUTE grant on create_group_booking_holds.
-- 3. Drop redundant non-unique idx_gift_vouchers_square_payment_id (already
--    covered by gift_vouchers_square_payment_id_unique_idx from 20261220).

CREATE OR REPLACE FUNCTION public.create_group_booking_holds(
  p_group jsonb,
  p_bookings jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_group_id uuid;
  v_item jsonb;
  v_booking_id uuid;
  v_booking_ids uuid[] := ARRAY[]::uuid[];
BEGIN
  IF jsonb_typeof(p_bookings) <> 'array' OR jsonb_array_length(p_bookings) < 2 THEN
    RAISE EXCEPTION 'Group checkout requires at least 2 suites.';
  END IF;

  INSERT INTO public.booking_groups (
    group_code,
    primary_guest_name,
    primary_guest_email,
    primary_guest_phone,
    check_in,
    check_out,
    nights,
    currency,
    total_cents,
    status
  )
  VALUES (
    p_group->>'group_code',
    p_group->>'primary_guest_name',
    lower(trim(p_group->>'primary_guest_email')),
    COALESCE(p_group->>'primary_guest_phone', ''),
    (p_group->>'check_in')::date,
    (p_group->>'check_out')::date,
    (p_group->>'nights')::integer,
    COALESCE(p_group->>'currency', 'CAD'),
    (p_group->>'total_cents')::integer,
    'pending_payment'
  )
  RETURNING id INTO v_group_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_bookings)
  LOOP
    INSERT INTO public.bookings (
      room_id,
      user_id,
      booking_group_id,
      confirmation_code,
      guest_name,
      guest_email,
      guest_phone,
      guest_count_adults,
      guest_count_children,
      estimated_arrival_time,
      special_requests,
      check_in,
      check_out,
      total_price,
      status,
      currency,
      nights,
      nightly_rate_cents,
      subtotal_cents,
      tax_cents,
      fee_cents,
      amount_total_cents,
      deposit_required_cents,
      amount_paid_cents,
      amount_refunded_cents,
      pricing_breakdown,
      rate_plan,
      rate_plan_label,
      promo_code,
      promo_claimed_at,
      discount_cents,
      addons_cents,
      selected_addons,
      payment_plan,
      payment_status,
      booking_source_id,
      expires_at
    )
    VALUES (
      (v_item->>'room_id')::uuid,
      NULLIF(v_item->>'user_id', '')::uuid,
      v_group_id,
      v_item->>'confirmation_code',
      v_item->>'guest_name',
      lower(trim(v_item->>'guest_email')),
      COALESCE(v_item->>'guest_phone', ''),
      COALESCE((v_item->>'guest_count_adults')::integer, 2),
      COALESCE((v_item->>'guest_count_children')::integer, 0),
      COALESCE(v_item->>'estimated_arrival_time', ''),
      COALESCE(v_item->>'special_requests', ''),
      (v_item->>'check_in')::date,
      (v_item->>'check_out')::date,
      (v_item->>'total_price')::numeric,
      'pending_payment',
      COALESCE(v_item->>'currency', 'CAD'),
      (v_item->>'nights')::integer,
      (v_item->>'nightly_rate_cents')::integer,
      (v_item->>'subtotal_cents')::integer,
      (v_item->>'tax_cents')::integer,
      (v_item->>'fee_cents')::integer,
      (v_item->>'amount_total_cents')::integer,
      (v_item->>'deposit_required_cents')::integer,
      0,
      0,
      COALESCE(v_item->'pricing_breakdown', '[]'::jsonb),
      COALESCE(v_item->>'rate_plan', 'flexible'),
      COALESCE(v_item->>'rate_plan_label', 'Best Flexible Rate'),
      NULLIF(v_item->>'promo_code', ''),
      NULLIF(v_item->>'promo_claimed_at', '')::timestamptz,
      COALESCE((v_item->>'discount_cents')::integer, 0),
      COALESCE((v_item->>'addons_cents')::integer, 0),
      COALESCE(v_item->'selected_addons', '[]'::jsonb),
      COALESCE(v_item->>'payment_plan', 'deposit'),
      'pending',
      NULLIF(v_item->>'booking_source_id', '')::uuid,
      (v_item->>'expires_at')::timestamptz
    )
    RETURNING id INTO v_booking_id;

    v_booking_ids := array_append(v_booking_ids, v_booking_id);
  END LOOP;

  RETURN jsonb_build_object(
    'group_id', v_group_id,
    'booking_ids', to_jsonb(v_booking_ids)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_group_booking_holds(jsonb, jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_group_booking_holds(jsonb, jsonb)
  TO service_role;

DROP INDEX IF EXISTS public.idx_gift_vouchers_square_payment_id;
