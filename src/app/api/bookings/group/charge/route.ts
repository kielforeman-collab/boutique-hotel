import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Square } from "square";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { isLocalDevMode } from "@/lib/localDevMode";
import {
  formatSquareError,
  getActiveSquareContext,
} from "@/lib/square";
import { checkRateLimit, getClientIp, deterministicUuid } from "@/lib/security";
import { signGuestBookingToken } from "@/lib/guestToken";
import { parseAndValidateStayDates } from "@/lib/services/pricing";
import {
  expireStaleBookingHolds,
  recomputeBookingRollup,
} from "@/lib/services/bookingLedger";
import { checkSuiteAvailability } from "@/lib/services/availabilityService";
import { validateSuiteStayEligibility } from "@/lib/services/roomUtils";
import {
  generateConfirmationCode,
  GuestDetailsSchema,
  normalizeGuestEmail,
  resolveAttachedUserId,
} from "@/lib/services/guestBookingUtils";
import {
  claimPromoCodeUsage,
  loadActiveRevenueConfig,
  lookupPromoCode,
  releasePromoCodeUsage,
} from "@/lib/services/revenueService";
import { calculateGroupStayPricing } from "@/lib/services/revenueUtils";
import {
  allocateGroupPaymentCents,
  generateGroupCode,
  MAX_GROUP_SUITES,
  validateGroupOccupancy,
  validateGroupRoomIds,
} from "@/lib/services/groupBookingUtils";
import { DIRECT_WEB_SOURCE_ID } from "@/lib/types/pms";
import {
  planGroupChargeCompensation,
  resolveCapturedMoneyForRollback,
  resolveGroupChargeIdempotency,
  resolvePromoClaimRelease,
  verifySquarePaymentAmount,
} from "@/lib/services/paymentUtils";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

const GroupChargeSchema = z.object({
  roomIds: z.array(z.string().min(1)).min(2).max(MAX_GROUP_SUITES),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentPlan: z.enum(["deposit", "full"]).default("deposit"),
  ratePlan: z
    .enum(["flexible", "non_refundable", "breakfast_included"])
    .default("flexible"),
  promoCode: z.string().trim().max(40).optional(),
  guestDetails: GuestDetailsSchema,
  sourceId: z.string().min(1),
  verificationToken: z.string().optional(),
  idempotencyKey: z.string().uuid(),
});


export async function POST(request: NextRequest) {
  let createdGroupId: string | null = null;
  let createdBookingIds: string[] = [];
  // Audit #2 B1: once Square captures, failures must refund or park in
  // needs_recovery — never mark failed and keep the guest's money.
  let capturedSquarePaymentId: string | null = null;
  let capturedAmountCents = 0;
  let capturedCurrency = "CAD";
  let isLocalFakePayment = false;
  let squareClientRef: Awaited<
    ReturnType<typeof getActiveSquareContext>
  >["client"] | null = null;
  let idempotencyKeyForRollback = "";
  // Audit #2 B3: promo slot claimed before capture; released on failure
  // (not on needs_recovery — the discounted stay may still be recovered).
  let claimedPromoId: string | null = null;

  try {
    const body = await request.json();
    const parsed = GroupChargeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please complete all required group reservation fields.",
        },
        { status: 400 }
      );
    }

    const {
      roomIds: rawRoomIds,
      checkIn,
      checkOut,
      paymentPlan,
      ratePlan,
      promoCode,
      guestDetails,
      sourceId,
      verificationToken,
      idempotencyKey,
    } = parsed.data;

    const validatedIds = validateGroupRoomIds(rawRoomIds, {
      minSuites: 2,
      maxSuites: MAX_GROUP_SUITES,
    });
    if (!validatedIds.ok) {
      return NextResponse.json({ error: validatedIds.error }, { status: 400 });
    }

    const resolvedEmail = normalizeGuestEmail(guestDetails.guestEmail);
    const resolvedName = guestDetails.guestName.trim();
    const resolvedPhone = guestDetails.guestPhone.trim();

    const clientIp = getClientIp(request);
    const rl = await checkRateLimit({
      key: `sq-group-charge:${clientIp}:${resolvedEmail}`,
      maxRequests: 6,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many payment attempts. Please wait ${rl.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const { data } = await supabase.auth.getUser();
      userId = resolveAttachedUserId({
        sessionUserId: data?.user?.id,
        sessionEmail: data?.user?.email,
        guestEmail: resolvedEmail,
      });
    } catch {
      userId = null;
    }

    const admin = createAdminClient();
    const { client: squareClient, config } = await getActiveSquareContext();
    const dateCheck = parseAndValidateStayDates(checkIn, checkOut, {
      yesterdayGrace: config.settings.allow_yesterday_checkin_grace,
    });
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }
    squareClientRef = squareClient;
    idempotencyKeyForRollback = idempotencyKey;
    isLocalFakePayment =
      isLocalDevMode() && sourceId.startsWith("local-dev-");

    if (!isLocalFakePayment && !config.settings.enable_web_payments_sdk) {
      return NextResponse.json(
        { error: "Embedded card payments are currently disabled." },
        { status: 400 }
      );
    }

    // Audit #2 B1: idempotency pre-check before creating holds, scoped
    // strictly to the requesting user/email (mirrors single charge).
    const { data: legZeroRow } = await admin
      .from("booking_payments")
      .select("id, booking_id, status")
      .eq("idempotency_key", `${idempotencyKey}:0`)
      .maybeSingle();

    if (legZeroRow) {
      const { data: legZeroBooking } = await admin
        .from("bookings")
        .select("id, booking_group_id, user_id, guest_email")
        .eq("id", legZeroRow.booking_id)
        .maybeSingle();
      const existingGroupId = legZeroBooking?.booking_group_id
        ? String(legZeroBooking.booking_group_id)
        : null;

      const [{ data: groupRow }, { data: siblingBookings }] =
        await Promise.all([
          existingGroupId
            ? admin
                .from("booking_groups")
                .select("*")
                .eq("id", existingGroupId)
                .maybeSingle()
            : Promise.resolve({ data: null }),
          existingGroupId
            ? admin
                .from("bookings")
                .select(
                  "id, room_id, user_id, guest_email, confirmation_code, amount_total_cents"
                )
                .eq("booking_group_id", existingGroupId)
            : Promise.resolve({ data: [] }),
        ]);

      const siblingIds = (siblingBookings ?? []).map((b) => String(b.id));
      const { data: siblingPayments } = siblingIds.length
        ? await admin
            .from("booking_payments")
            .select("id, booking_id, status, amount_cents, receipt_url")
            .in("booking_id", siblingIds)
            .like("idempotency_key", `${idempotencyKey}:%`)
        : { data: [] };

      const decision = resolveGroupChargeIdempotency({
        existingRows: siblingPayments ?? [],
        existingBookings: siblingBookings ?? [],
        requesterUserId: userId,
        requesterEmail: resolvedEmail,
      });

      if (decision.kind === "reject-foreign") {
        return NextResponse.json(
          {
            error:
              "This payment reference belongs to another session. Please refresh and try again.",
            canRotateKey: true,
          },
          { status: 409 }
        );
      }

      if (decision.kind === "reject-pending") {
        return NextResponse.json(
          {
            error:
              "This payment is still processing. Please wait a few seconds before retrying.",
          },
          { status: 409 }
        );
      }

      if (decision.kind === "replay-completed" && groupRow) {
        // Repair a group left un-confirmed by a crash after capture.
        if (groupRow.status !== "confirmed") {
          await admin
            .from("booking_groups")
            .update({
              status: "confirmed",
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingGroupId);
        }
        const roomIdsForNames = (siblingBookings ?? []).map((b) =>
          String(b.room_id)
        );
        const { data: roomRows } = await admin
          .from("rooms")
          .select("id, name")
          .in("id", roomIdsForNames);
        const roomNameById = new Map(
          (roomRows ?? []).map((r) => [String(r.id), String(r.name)])
        );
        const paidByBooking = new Map<string, number>();
        for (const p of siblingPayments ?? []) {
          paidByBooking.set(
            String(p.booking_id),
            (paidByBooking.get(String(p.booking_id)) ?? 0) +
              Number(p.amount_cents || 0)
          );
        }
        return NextResponse.json({
          success: true,
          groupId: existingGroupId,
          groupCode: groupRow.group_code,
          checkIn: groupRow.check_in,
          checkOut: groupRow.check_out,
          nights: groupRow.nights,
          currency: groupRow.currency,
          groupTotalCents: groupRow.total_cents,
          groupPaidCents: [...paidByBooking.values()].reduce(
            (sum, cents) => sum + cents,
            0
          ),
          receiptUrl: siblingPayments?.[0]?.receipt_url ?? null,
          bookings: (siblingBookings ?? []).map((b) => ({
            id: String(b.id),
            roomId: String(b.room_id),
            roomName: roomNameById.get(String(b.room_id)) ?? "Suite",
            confirmationCode: b.confirmation_code,
            guestToken: signGuestBookingToken({
              bookingId: String(b.id),
              guestEmail: String(b.guest_email || resolvedEmail),
            }),
            amountTotalCents: b.amount_total_cents,
            amountPaidCents: paidByBooking.get(String(b.id)) ?? 0,
          })),
        });
      }

      if (decision.kind === "proceed" && decision.staleRowBookingIds.length) {
        // Clear compensated/failed leg rows so their unique keys can be
        // reused by this fresh attempt. The failed bookings/group remain
        // as the audit trail.
        await admin
          .from("booking_payments")
          .delete()
          .in("booking_id", decision.staleRowBookingIds)
          .like("idempotency_key", `${idempotencyKey}:%`);
      }
    }

    await expireStaleBookingHolds();

    // Audit #2 F6 parity: cap active pending holds like single charge, so
    // one identity cannot park inventory across many group attempts.
    const holdQuery = admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("status", "pending_payment");
    const { count: activeHoldCount } = userId
      ? await holdQuery.eq("user_id", userId)
      : await holdQuery.eq("guest_email", resolvedEmail);
    if ((activeHoldCount ?? 0) >= 2) {
      return NextResponse.json(
        {
          error:
            "You already have pending payment holds in progress. Complete or wait for them to expire before starting another.",
        },
        { status: 429 }
      );
    }

    const [roomsRes, revenueConfig, promoRecord] = await Promise.all([
      admin.from("rooms").select("*").in("id", validatedIds.roomIds),
      loadActiveRevenueConfig(),
      promoCode ? lookupPromoCode(promoCode) : Promise.resolve(null),
    ]);

    const roomMap = new Map<string, Record<string, unknown>>(
      ((roomsRes.data ?? []) as Array<Record<string, unknown>>).map((r) => [
        String(r.id),
        r,
      ])
    );

    const holdExpiresAt = new Date(
      Date.now() + config.settings.hold_ttl_minutes * 60 * 1000
    ).toISOString();

    // Validate eligibility and live availability for every suite, then
    // price the group in one pass so a fixed-amount promo applies once
    // per group order (audit #2 B3), identical to group quote.
    const preparedRooms: Array<Record<string, unknown>> = [];

    for (const roomId of validatedIds.roomIds) {
      const room = roomMap.get(roomId);
      if (!room) {
        return NextResponse.json(
          { error: "One of the selected suites could not be found." },
          { status: 404 }
        );
      }

      const stayCheck = validateSuiteStayEligibility({
        status: room.status ? String(room.status) : "active",
        minNights: Number(room.min_nights ?? 1),
        maxNights: Number(room.max_nights ?? 60),
        nights: dateCheck.nights,
      });
      if (!stayCheck.ok) {
        return NextResponse.json(
          { error: `${String(room.name)}: ${stayCheck.error}` },
          { status: 400 }
        );
      }

      const availability = await checkSuiteAvailability({
        roomId,
        checkIn,
        checkOut,
        skipExpireHolds: true,
      });
      if (!availability.available) {
        return NextResponse.json(
          {
            error: `${String(room.name)} is unavailable for ${checkIn} to ${checkOut}.`,
          },
          { status: 409 }
        );
      }

      preparedRooms.push(room);
    }

    // Audit #2 F6 parity: party must fit the suites' combined occupancy.
    const occupancyCheck = validateGroupOccupancy({
      adults: guestDetails.adults ?? 2,
      children: guestDetails.children ?? 0,
      suites: preparedRooms.map((room) => ({
        maxAdults: Number(room.max_adults ?? room.capacity ?? 2),
        maxChildren: Number(room.max_children ?? 0),
        capacity: Number(room.capacity ?? 2),
      })),
    });
    if (!occupancyCheck.ok) {
      return NextResponse.json({ error: occupancyCheck.error }, { status: 400 });
    }

    const groupPricing = calculateGroupStayPricing(
      preparedRooms.map((room) => ({
        baseNightlyDollars: Number(room.price_per_night),
        roomId: String(room.id),
        checkIn,
        nights: dateCheck.nights,
        paymentPlan,
        ratePlan,
        settings: config.settings,
        rateRules: revenueConfig.rateRules,
        inputPromoCode: promoCode,
        promoRecord,
      }))
    );

    const preparedSuites = preparedRooms.map((room, index) => ({
      room,
      confirmationCode: generateConfirmationCode(),
      pricing: groupPricing[index].pricing,
      dynamic: groupPricing[index].dynamic,
    }));

    const promoError = preparedSuites.find((s) => s.dynamic.promoError)
      ?.dynamic.promoError;
    if (promoCode && promoError) {
      return NextResponse.json({ error: promoError }, { status: 400 });
    }

    // Audit #2 B3: claim the promo slot atomically BEFORE holds/capture
    // (one slot per group checkout, D2). Cap exhaustion is a 409, not a
    // silently undiscounted charge.
    const appliedPromoCode = preparedSuites[0]?.dynamic.promoCode ?? null;
    if (appliedPromoCode) {
      const claim = await claimPromoCodeUsage(appliedPromoCode);
      if (!claim.claimed) {
        return NextResponse.json(
          { error: "This promo code has reached its usage limit." },
          { status: 409 }
        );
      }
      claimedPromoId = claim.promoId;
    }
    const promoClaimedAt = claimedPromoId ? new Date().toISOString() : null;

    const currency = (config.settings.currency || "CAD").toUpperCase();
    const groupTotalCents = preparedSuites.reduce(
      (sum, s) => sum + s.pricing.totalCents,
      0
    );
    const groupChargeNowCents = preparedSuites.reduce(
      (sum, s) => sum + s.pricing.chargeNowCents,
      0
    );
    const groupCode = generateGroupCode();

    const groupPayload = {
      group_code: groupCode,
      primary_guest_name: resolvedName,
      primary_guest_email: resolvedEmail,
      primary_guest_phone: resolvedPhone,
      check_in: checkIn,
      check_out: checkOut,
      nights: dateCheck.nights,
      currency,
      total_cents: groupTotalCents,
    };

    const bookingsPayload = preparedSuites.map((item) => ({
      room_id: String(item.room.id),
      user_id: userId,
      confirmation_code: item.confirmationCode,
      guest_name: resolvedName,
      guest_email: resolvedEmail,
      guest_phone: resolvedPhone,
      guest_count_adults: guestDetails.adults ?? 2,
      guest_count_children: guestDetails.children ?? 0,
      estimated_arrival_time: (guestDetails.estimatedArrivalTime || "").trim(),
      special_requests: (guestDetails.specialRequests || "").trim(),
      check_in: checkIn,
      check_out: checkOut,
      total_price: Number((item.pricing.totalCents / 100).toFixed(2)),
      currency,
      nights: item.pricing.nights,
      nightly_rate_cents: item.pricing.nightlyRateCents,
      subtotal_cents: item.pricing.subtotalCents,
      tax_cents: item.pricing.taxCents,
      fee_cents: item.pricing.feeCents,
      amount_total_cents: item.pricing.totalCents,
      deposit_required_cents: item.pricing.depositCents,
      pricing_breakdown: item.pricing.stayLineItems,
      rate_plan: item.dynamic.ratePlan ?? "flexible",
      rate_plan_label: item.dynamic.ratePlanLabel ?? "Best Flexible Rate",
      promo_code: item.dynamic.promoCode,
      promo_claimed_at: promoClaimedAt,
      discount_cents: item.dynamic.discountCents,
      addons_cents: item.dynamic.addonsCents,
      selected_addons: item.dynamic.selectedAddons,
      payment_plan: item.pricing.paymentPlan,
      booking_source_id: DIRECT_WEB_SOURCE_ID,
      expires_at: holdExpiresAt,
    }));

    // 1. Atomically acquire all suite holds inside one Postgres transaction
    if (!isLocalDevMode()) {
      const { data: rpcData, error: rpcErr } = await admin.rpc(
        "create_group_booking_holds",
        {
          p_group: groupPayload,
          p_bookings: bookingsPayload,
        }
      );

      if (rpcErr) {
        // Holds never landed and no money moved — release the promo slot.
        if (claimedPromoId) {
          await releasePromoCodeUsage(claimedPromoId);
          claimedPromoId = null;
        }
        if (rpcErr.code === "23P01") {
          return NextResponse.json(
            {
              error:
                "One of the selected suites was just booked for overlapping dates. No charge was made.",
            },
            { status: 409 }
          );
        }
        logger.error("create_group_booking_holds RPC error", { error: rpcErr.message });
        return NextResponse.json(
          { error: "Could not reserve group suite holds. Please try again." },
          { status: 500 }
        );
      }

      const resultObj = rpcData as {
        group_id?: string;
        booking_ids?: string[];
      } | null;
      if (
        !resultObj?.group_id ||
        !Array.isArray(resultObj.booking_ids) ||
        resultObj.booking_ids.length !== preparedSuites.length
      ) {
        throw new Error("Group hold RPC returned an invalid response.");
      }
      createdGroupId = String(resultObj.group_id);
      createdBookingIds = resultObj.booking_ids.map(String);
    } else {
      // Local Dev Mode fallback
      const nowIso = new Date().toISOString();
      const { data: grpRow, error: grpErr } = await admin
        .from("booking_groups")
        .insert({
          ...groupPayload,
          status: "pending_payment",
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select("*")
        .single();
      if (grpErr || !grpRow) {
        throw new Error(grpErr?.message || "Failed to create local booking group.");
      }
      createdGroupId = String(grpRow.id);

      for (const bPayload of bookingsPayload) {
        const { data: bRow, error: bErr } = await admin
          .from("bookings")
          .insert({
            ...bPayload,
            booking_group_id: createdGroupId,
            status: "pending_payment",
            payment_status: "pending",
            amount_paid_cents: 0,
            amount_refunded_cents: 0,
          })
          .select("id")
          .single();
        if (bErr || !bRow) {
          throw new Error(bErr?.message || "Failed to reserve suite hold.");
        }
        createdBookingIds.push(String(bRow.id));
      }
    }

    // 2. Pending ledger rows BEFORE capture (audit #2 B1): the Square
    // webhook always has rows to reconcile if we crash post-capture, and
    // the idempotency pre-check above can see this attempt. Checked
    // inserts (B2) — a failed row aborts before any money moves.
    const paymentKind = paymentPlan === "full" ? "full" : "deposit";
    for (const [idx, suite] of preparedSuites.entries()) {
      const { error: pendingErr } = await admin
        .from("booking_payments")
        .insert({
          booking_id: createdBookingIds[idx],
          kind: paymentKind,
          method: "square_web",
          status: "pending",
          currency,
          amount_cents: suite.pricing.chargeNowCents,
          idempotency_key: `${idempotencyKey}:${idx}`,
        });
      if (pendingErr) {
        throw new Error(
          pendingErr.message || "Could not initialize group payment ledger."
        );
      }
    }

    // 3. Process a single Square payment for the combined group charge
    let squarePaymentId: string | null = null;
    let squareOrderId: string | null = null;
    let receiptUrl: string | null = null;
    let cardBrand = "CARD";
    let cardLast4 = "0000";
    let paidCentsActual = groupChargeNowCents;

    if (isLocalFakePayment) {
      squarePaymentId = `local_sq_grp_${idempotencyKey.slice(0, 12)}`;
      cardBrand = "VISA";
      cardLast4 = "1111";
    } else {
      const suiteNames = preparedSuites
        .map((s) => String(s.room.name))
        .join(" + ");
      const paymentRes = await squareClient.payments.create({
        idempotencyKey,
        sourceId,
        locationId: config.locationId,
        autocomplete: true,
        referenceId: createdGroupId,
        amountMoney: {
          amount: BigInt(groupChargeNowCents),
          currency: currency as Square.Currency,
        },
        verificationToken: verificationToken || undefined,
        buyerEmailAddress: resolvedEmail,
        note: `Group Stay ${groupCode} (${suiteNames} · ${checkIn} to ${checkOut})`.slice(
          0,
          490
        ),
      });

      const sqPayment = paymentRes.payment;
      if (!sqPayment || sqPayment.status !== "COMPLETED") {
        throw new Error("Square did not complete the group stay payment.");
      }

      // From here on, money has moved: record capture BEFORE any further
      // validation using Square's actual captured amount/currency so an
      // amount-mismatch rollback refunds what Square actually took.
      const capturedMoney = resolveCapturedMoneyForRollback({
        amountMoney: sqPayment.amountMoney,
        fallbackAmountCents: groupChargeNowCents,
        fallbackCurrency: currency,
      });
      capturedSquarePaymentId = sqPayment.id ?? null;
      capturedAmountCents = capturedMoney.amountCents;
      capturedCurrency = capturedMoney.currency;

      const verification = verifySquarePaymentAmount({
        amountMoney: sqPayment.amountMoney,
        expectedAmountCents: groupChargeNowCents,
        expectedCurrency: currency,
      });
      if (!verification.ok) {
        logger.error("Group Square amount verification failed", {
          reason: verification.reason,
          groupId: createdGroupId,
          squarePaymentId: sqPayment.id ?? null,
          expectedAmountCents: groupChargeNowCents,
          expectedCurrency: currency,
        });
        throw new Error(
          "Payment amount could not be verified. The charge will be refunded automatically."
        );
      }

      squarePaymentId = sqPayment.id ?? null;
      squareOrderId = sqPayment.orderId ?? null;
      receiptUrl = sqPayment.receiptUrl ?? null;
      cardBrand = sqPayment.cardDetails?.card?.cardBrand ?? "CARD";
      cardLast4 = sqPayment.cardDetails?.card?.last4 ?? "";
      paidCentsActual = groupChargeNowCents;
    }

    // 4. Allocate payment penny-for-penny across each suite's ledger row.
    // Checked updates (audit #2 B2): any failure throws into the
    // post-capture compensation path — never confirm a group whose
    // ledger write failed.
    const allocations = allocateGroupPaymentCents(
      preparedSuites.map((s, idx) => ({
        id: createdBookingIds[idx],
        dueCents: s.pricing.chargeNowCents,
      })),
      paidCentsActual
    );

    const paidNowIso = new Date().toISOString();

    for (const [idx, alloc] of allocations.entries()) {
      const { error: ledgerErr } = await admin
        .from("booking_payments")
        .update({
          status: "completed",
          amount_cents: alloc.allocatedCents,
          square_payment_id: squarePaymentId,
          square_order_id: squareOrderId,
          receipt_url: receiptUrl,
          card_brand: cardBrand,
          card_last_4: cardLast4,
          paid_at: paidNowIso,
          updated_at: paidNowIso,
        })
        .eq("idempotency_key", `${idempotencyKey}:${idx}`);
      if (ledgerErr) {
        throw new Error(
          ledgerErr.message || "Could not finalize group payment ledger."
        );
      }
    }
    for (const alloc of allocations) {
      await recomputeBookingRollup(alloc.id);
    }

    const { error: groupErr } = await admin
      .from("booking_groups")
      .update({
        status: "confirmed",
        square_payment_id: squarePaymentId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", createdGroupId);
    if (groupErr) {
      throw new Error(groupErr.message || "Could not confirm booking group.");
    }

    revalidatePath("/admin/bookings");
    revalidatePath("/admin/calendar");
    revalidatePath("/admin/housekeeping");
    revalidatePath("/profile");

    const responseBookings = preparedSuites.map((s, idx) => {
      const bookingId = createdBookingIds[idx];
      const alloc = allocations[idx];
      const guestToken = signGuestBookingToken({
        bookingId,
        guestEmail: resolvedEmail,
      });
      return {
        id: bookingId,
        roomId: String(s.room.id),
        roomName: String(s.room.name),
        confirmationCode: s.confirmationCode,
        guestToken,
        amountTotalCents: s.pricing.totalCents,
        amountPaidCents: alloc.allocatedCents,
      };
    });

    return NextResponse.json({
      success: true,
      groupId: createdGroupId,
      groupCode,
      checkIn,
      checkOut,
      nights: dateCheck.nights,
      currency,
      groupTotalCents,
      groupPaidCents: paidCentsActual,
      receiptUrl,
      bookings: responseBookings,
    });
  } catch (err) {
    // Audit #2 B1 compensation: before capture, failing the holds is
    // enough; after capture, refund first and only mark failed once the
    // refund lands — if the refund fails, park in needs_recovery so the
    // guest's payment is never silently abandoned.
    let compensationOutcome: "failed" | "needs-recovery" = "failed";
    if (createdGroupId || createdBookingIds.length > 0) {
      const admin = createAdminClient();
      const nowIso = new Date().toISOString();

      let compensation = planGroupChargeCompensation({
        capturedSquarePaymentId,
      });

      if (compensation === "refund-then-mark-failed") {
        let refundSucceeded = isLocalFakePayment;
        if (!isLocalFakePayment && squareClientRef && capturedSquarePaymentId) {
          try {
            const refundRes = await squareClientRef.refunds.refundPayment({
              idempotencyKey: deterministicUuid(
                "group-charge-rollback:" + idempotencyKeyForRollback
              ),
              paymentId: capturedSquarePaymentId,
              amountMoney: {
                amount: BigInt(capturedAmountCents),
                currency: capturedCurrency as Square.Currency,
              },
              reason: "Group reservation could not be completed",
            });
            refundSucceeded = Boolean(refundRes.refund?.id);
          } catch (refundErr) {
            logger.error("Group charge compensating refund failed", {
              groupId: createdGroupId,
              squarePaymentId: capturedSquarePaymentId,
              error: refundErr,
            });
            refundSucceeded = false;
          }
        }
        compensation = planGroupChargeCompensation({
          capturedSquarePaymentId,
          compensatingRefundSucceeded: refundSucceeded,
        });
      }

      if (compensation === "needs-recovery") {
        compensationOutcome = "needs-recovery";
        logger.error(
          "Group charge captured but compensation failed — needs recovery",
          {
            groupId: createdGroupId,
            bookingIds: createdBookingIds,
            squarePaymentId: capturedSquarePaymentId,
            amountCents: capturedAmountCents,
            currency: capturedCurrency,
          }
        );
        if (createdBookingIds.length > 0) {
          await admin
            .from("bookings")
            .update({ expires_at: null, updated_at: nowIso })
            .in("id", createdBookingIds);
        }
        if (createdGroupId) {
          await admin
            .from("booking_groups")
            .update({
              status: "needs_recovery",
              square_payment_id: capturedSquarePaymentId,
              updated_at: nowIso,
            })
            .eq("id", createdGroupId);
        }
      } else {
        if (createdBookingIds.length > 0) {
          await admin
            .from("booking_payments")
            .update({
              status: capturedSquarePaymentId ? "refunded" : "failed",
              updated_at: nowIso,
            })
            .in("booking_id", createdBookingIds)
            .like("idempotency_key", `${idempotencyKeyForRollback}:%`);
          await admin
            .from("bookings")
            .update({
              status: "failed",
              payment_status: "failed",
              expires_at: null,
              updated_at: nowIso,
            })
            .in("id", createdBookingIds);
        }
        if (createdGroupId) {
          await admin
            .from("booking_groups")
            .update({ status: "failed", updated_at: nowIso })
            .eq("id", createdGroupId);
        }
      }
    }

    // Audit #2 B3: release the promo slot on failure (incl. compensating
    // refund); keep it when parked in needs_recovery.
    if (
      resolvePromoClaimRelease({
        claimed: Boolean(claimedPromoId),
        outcome: compensationOutcome,
      }) === "release"
    ) {
      await releasePromoCodeUsage(claimedPromoId);
      claimedPromoId = null;
    }

    const formatted = formatSquareError(err);
    logger.error("Group charge API error", { detail: formatted, error: err });
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.statusCode }
    );
  }
}
