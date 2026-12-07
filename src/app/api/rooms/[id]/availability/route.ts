import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  extractActiveSquarePublicConfig,
  getPublicHotelSettings,
} from "@/lib/services/settingsService";
import {
  calculateInclusiveStayPricing,
  parseAndValidateStayDates,
} from "@/lib/services/pricing";
import { expireStaleBookingHolds } from "@/lib/services/bookingLedger";
import type { PaymentPlan } from "@/lib/types/payments";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: roomId } = await context.params;
    const { searchParams } = new URL(request.url);
    const checkIn = searchParams.get("checkIn") ?? "";
    const checkOut = searchParams.get("checkOut") ?? "";
    const rawPlan = searchParams.get("paymentPlan");
    const paymentPlan: PaymentPlan = rawPlan === "full" ? "full" : "deposit";

    await expireStaleBookingHolds();

    const admin = createAdminClient();
    const [{ data: room, error: roomError }, settings] = await Promise.all([
      admin.from("rooms").select("*").eq("id", roomId).maybeSingle(),
      getPublicHotelSettings(),
    ]);

    if (roomError || !room) {
      return NextResponse.json({ error: "Suite not found." }, { status: 404 });
    }

    // Fetch active future bookings/holds for this room
    const todayIso = new Date().toISOString().slice(0, 10);
    const { data: activeBookings } = await admin
      .from("bookings")
      .select("id, check_in, check_out, status")
      .eq("room_id", roomId)
      .in("status", ["confirmed", "pending_payment"])
      .gte("check_out", todayIso);

    const blockedRanges = (activeBookings ?? []).map((b) => ({
      checkIn: String(b.check_in).slice(0, 10),
      checkOut: String(b.check_out).slice(0, 10),
    }));

    const squareConfig = extractActiveSquarePublicConfig(settings);

    let available = true;
    let dateError: string | null = null;
    let pricing = calculateInclusiveStayPricing({
      nightlyRateDollars: Number(room.price_per_night),
      nights: 1,
      paymentPlan: "full",
      settings,
    });

    if (checkIn && checkOut) {
      const dateCheck = parseAndValidateStayDates(checkIn, checkOut);
      if (!dateCheck.ok) {
        available = false;
        dateError = dateCheck.error;
      } else {
        // Overlap test for half-open [checkIn, checkOut)
        const hasOverlap = blockedRanges.some(
          (range) => checkIn < range.checkOut && checkOut > range.checkIn
        );
        available = !hasOverlap;
        if (hasOverlap) {
          dateError =
            "This suite is already reserved for one or more of your selected dates.";
        }
        pricing = calculateInclusiveStayPricing({
          nightlyRateDollars: Number(room.price_per_night),
          nights: dateCheck.nights,
          paymentPlan,
          settings,
        });
      }
    }

    return NextResponse.json({
      room: {
        id: room.id,
        name: room.name,
        category: room.category,
        image_url: room.image_url,
        price_per_night: Number(room.price_per_night),
      },
      available,
      dateError,
      blockedRanges,
      pricing,
      policy: {
        currency: settings.currency,
        timezone: settings.timezone,
        checkinHour: settings.checkin_hour,
        checkoutHour: settings.checkout_hour,
        freeCancellationHours: settings.free_cancellation_hours,
        requireOneNightDeposit: settings.require_one_night_deposit,
        allowFullPaymentAtCheckout: settings.allow_full_payment_at_checkout,
      },
      square: squareConfig,
    });
  } catch (err) {
    console.error("Availability API error:", err);
    return NextResponse.json(
      { error: "Unable to check suite availability right now." },
      { status: 500 }
    );
  }
}
