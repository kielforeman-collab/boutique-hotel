import { NextResponse, type NextRequest } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  buildSquareOrderInput,
  formatSquareError,
  getActiveSquareContext,
} from "@/lib/square";
import { checkRateLimit, getTrustedOrigin } from "@/lib/security";
import {
  calculateInclusiveStayPricing,
  parseAndValidateStayDates,
} from "@/lib/services/pricing";
import { expireStaleBookingHolds } from "@/lib/services/bookingLedger";
import { checkSuiteAvailability } from "@/lib/services/availabilityService";
import { validateSuiteStayEligibility } from "@/lib/services/roomUtils";
import { DIRECT_WEB_SOURCE_ID } from "@/lib/types/pms";

export const runtime = "nodejs";

const CheckoutLinkSchema = z.object({
  roomId: z.string().min(1),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentPlan: z.enum(["deposit", "full"]).default("deposit"),
  bookingSourceCode: z.string().trim().max(40).optional(),
});

export async function POST(request: NextRequest) {
  let createdBookingId: string | null = null;
  let createdPaymentRowId: string | null = null;

  try {
    const body = await request.json();
    const parsed = CheckoutLinkSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid checkout request." },
        { status: 400 }
      );
    }

    const { roomId, checkIn, checkOut, paymentPlan, bookingSourceCode } =
      parsed.data;

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Please sign in to proceed to Square Checkout." },
        { status: 401 }
      );
    }

    const rl = checkRateLimit({
      key: `sq-checkout-link:${user.id}`,
      maxRequests: 8,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many checkout attempts. Please wait ${rl.retryAfterSeconds}s and try again.`,
        },
        { status: 429 }
      );
    }

    const dateCheck = parseAndValidateStayDates(checkIn, checkOut);
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }

    const { client: squareClient, config } = await getActiveSquareContext();
    if (!config.settings.enable_hosted_checkout) {
      return NextResponse.json(
        { error: "Square Hosted Checkout links are currently disabled." },
        { status: 400 }
      );
    }

    await expireStaleBookingHolds();
    const admin = createAdminClient();

    const { count: activeHoldCount } = await admin
      .from("bookings")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "pending_payment");

    if ((activeHoldCount ?? 0) >= 2) {
      return NextResponse.json(
        {
          error:
            "You already have 2 pending checkout holds. Complete or wait for them to expire before creating another.",
        },
        { status: 429 }
      );
    }

    const { data: room, error: roomError } = await admin
      .from("rooms")
      .select("*")
      .eq("id", roomId)
      .single();

    if (roomError || !room) {
      return NextResponse.json({ error: "Suite not found." }, { status: 404 });
    }

    const stayCheck = validateSuiteStayEligibility({
      status: room.status ? String(room.status) : "active",
      minNights: Number(room.min_nights ?? 1),
      maxNights: Number(room.max_nights ?? 60),
      nights: dateCheck.nights,
    });
    if (!stayCheck.ok) {
      return NextResponse.json({ error: stayCheck.error }, { status: 400 });
    }

    const availability = await checkSuiteAvailability({
      roomId: room.id,
      checkIn,
      checkOut,
      skipExpireHolds: true,
    });
    if (!availability.available) {
      return NextResponse.json(
        {
          error:
            availability.conflictMessage ||
            "This suite is unavailable for your selected dates.",
        },
        { status: 409 }
      );
    }

    const pricing = calculateInclusiveStayPricing({
      nightlyRateDollars: Number(room.price_per_night),
      nights: dateCheck.nights,
      paymentPlan,
      settings: config.settings,
    });

    const holdExpiresAt = new Date(
      Date.now() + config.settings.hold_ttl_minutes * 60 * 1000
    ).toISOString();

    let resolvedSourceId = DIRECT_WEB_SOURCE_ID;
    if (bookingSourceCode) {
      const { data: srcRow } = await admin
        .from("booking_sources")
        .select("id")
        .eq("code", bookingSourceCode)
        .maybeSingle();
      if (srcRow?.id) resolvedSourceId = String(srcRow.id);
    }

    const { data: booking, error: bookingError } = await admin
      .from("bookings")
      .insert({
        room_id: room.id,
        user_id: user.id,
        check_in: checkIn,
        check_out: checkOut,
        total_price: Number((pricing.totalCents / 100).toFixed(2)),
        status: "pending_payment",
        currency: pricing.currency,
        nights: pricing.nights,
        nightly_rate_cents: pricing.nightlyRateCents,
        subtotal_cents: pricing.subtotalCents,
        tax_cents: pricing.taxCents,
        fee_cents: pricing.feeCents,
        amount_total_cents: pricing.totalCents,
        deposit_required_cents: pricing.depositCents,
        amount_paid_cents: 0,
        amount_refunded_cents: 0,
        pricing_breakdown: pricing.stayLineItems,
        payment_plan: pricing.paymentPlan,
        payment_status: "pending",
        booking_source_id: resolvedSourceId,
        expires_at: holdExpiresAt,
      })
      .select("*")
      .single();

    if (bookingError || !booking) {
      if (bookingError?.code === "23P01") {
        return NextResponse.json(
          {
            error:
              "This suite was just booked for overlapping dates. Please choose different dates.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: bookingError?.message || "Could not reserve room hold." },
        { status: 500 }
      );
    }

    createdBookingId = booking.id;

    const idempotencyKey = crypto.randomUUID();
    const paymentKind = pricing.paymentPlan === "full" ? "full" : "deposit";

    const { data: paymentRow, error: paymentRowError } = await admin
      .from("booking_payments")
      .insert({
        booking_id: booking.id,
        kind: paymentKind,
        method: "square_checkout_link",
        status: "pending",
        currency: pricing.currency,
        amount_cents: pricing.chargeNowCents,
        idempotency_key: idempotencyKey,
      })
      .select("*")
      .single();

    if (paymentRowError || !paymentRow) {
      throw new Error(
        paymentRowError?.message || "Failed to create pending payment row."
      );
    }

    createdPaymentRowId = paymentRow.id;

    const orderInput = buildSquareOrderInput({
      locationId: config.locationId,
      referenceId: booking.id,
      currency: pricing.currency,
      roomName: room.name,
      checkIn,
      checkOut,
      lineItems: pricing.chargeNowLineItems,
      note:
        paymentKind === "deposit"
          ? `1-Night Deposit (${checkIn} to ${checkOut})`
          : `Full Stay Payment (${checkIn} to ${checkOut})`,
    });

    const origin = getTrustedOrigin(request, config.webhookUrl);
    const redirectUrl = `${origin}/checkout/confirmation?bookingId=${booking.id}`;

    const linkRes = await squareClient.checkout.paymentLinks.create({
      idempotencyKey,
      description: `${room.name} (${checkIn} to ${checkOut})`,
      order: orderInput,
      checkoutOptions: {
        redirectUrl,
        askForShippingAddress: false,
        acceptedPaymentMethods: {
          applePay: config.settings.enable_apple_pay,
          googlePay: config.settings.enable_google_pay,
        },
      },
      prePopulatedData: {
        buyerEmail: user.email ?? undefined,
      },
    });

    const paymentLink = linkRes.paymentLink;
    if (!paymentLink?.url || !paymentLink?.id) {
      throw new Error("Square did not return a hosted checkout URL.");
    }

    await admin
      .from("booking_payments")
      .update({
        square_payment_link_id: paymentLink.id,
        square_payment_link_url: paymentLink.url,
        square_order_id: paymentLink.orderId ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", paymentRow.id);

    return NextResponse.json({
      success: true,
      url: paymentLink.url,
      bookingId: booking.id,
    });
  } catch (err) {
    if (createdPaymentRowId || createdBookingId) {
      const admin = createAdminClient();
      if (createdPaymentRowId) {
        await admin
          .from("booking_payments")
          .update({ status: "failed", updated_at: new Date().toISOString() })
          .eq("id", createdPaymentRowId);
      }
      if (createdBookingId) {
        await admin
          .from("bookings")
          .update({
            status: "failed",
            payment_status: "failed",
            expires_at: null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", createdBookingId);
      }
    }

    const formatted = formatSquareError(err);
    console.error("Square checkout-link error:", formatted, err);
    return NextResponse.json(
      { error: formatted.message, code: formatted.code },
      { status: formatted.statusCode }
    );
  }
}
