import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  extractActiveSquarePublicConfig,
  getPublicHotelSettings,
} from "@/lib/services/settingsService";
import { parseAndValidateStayDates } from "@/lib/services/pricing";
import { checkSuiteAvailability } from "@/lib/services/availabilityService";
import { validateSuiteStayEligibility } from "@/lib/services/roomUtils";
import {
  loadActiveRevenueConfig,
  lookupPromoCode,
} from "@/lib/services/revenueService";
import { calculateGroupStayPricing } from "@/lib/services/revenueUtils";
import {
  MAX_GROUP_SUITES,
  validateGroupRoomIds,
} from "@/lib/services/groupBookingUtils";
import { RATE_PLAN_CATALOG, normalizeRatePlan } from "@/lib/services/ratePlanUtils";
import type { PaymentPlan } from "@/lib/types/payments";
import { logger } from "@/lib/logger";
import { checkRateLimit, getClientIp } from "@/lib/security";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const GroupQuoteSchema = z.object({
  roomIds: z.array(z.string().min(1)).min(1).max(MAX_GROUP_SUITES),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paymentPlan: z.enum(["deposit", "full"]).optional().default("deposit"),
  ratePlan: z
    .enum(["flexible", "non_refundable", "breakfast_included"])
    .optional()
    .default("flexible"),
  promoCode: z.string().trim().max(40).optional(),
});

export async function POST(request: NextRequest) {
  try {
    // Promo/pricing scraping bound (audit #2 B9): quote was unlimited,
    // making it a free promo-validity oracle.
    const rl = await checkRateLimit({
      key: `group-quote:${getClientIp(request)}`,
      maxRequests: 30,
      windowMs: 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${rl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = GroupQuoteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please select valid dates and suites.",
        },
        { status: 400 }
      );
    }

    const { checkIn, checkOut, promoCode } = parsed.data;
    const paymentPlan: PaymentPlan = parsed.data.paymentPlan;
    const ratePlan = normalizeRatePlan(parsed.data.ratePlan);

    const validatedIds = validateGroupRoomIds(parsed.data.roomIds, {
      minSuites: 1,
      maxSuites: MAX_GROUP_SUITES,
    });
    if (!validatedIds.ok) {
      return NextResponse.json({ error: validatedIds.error }, { status: 400 });
    }

    const admin = createAdminClient();
    const [roomsRes, settings, revenueConfig, promoRecord] = await Promise.all([
      admin.from("rooms").select("*").in("id", validatedIds.roomIds),
      getPublicHotelSettings(),
      loadActiveRevenueConfig(),
      promoCode ? lookupPromoCode(promoCode) : Promise.resolve(null),
    ]);

    const dateCheck = parseAndValidateStayDates(checkIn, checkOut, {
      yesterdayGrace: settings.allow_yesterday_checkin_grace,
    });
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }

    if (roomsRes.error) {
      logger.error("Group quote rooms error", { error: roomsRes.error.message });
      return NextResponse.json(
        { error: "Unable to load selected suites." },
        { status: 500 }
      );
    }

    const roomMap = new Map<string, Record<string, unknown>>(
      ((roomsRes.data ?? []) as Array<Record<string, unknown>>).map((r) => [
        String(r.id),
        r,
      ])
    );

    // Gather room + availability per suite first; pricing runs once via
    // calculateGroupStayPricing so a fixed-amount promo applies once per
    // group order (audit #2 B3) with math identical to group charge.
    const suiteChecks = await Promise.all(
      validatedIds.roomIds.map(async (roomId) => {
        const room = roomMap.get(roomId);
        if (!room) {
          return { roomId, room: null, available: false, conflictMessage: "Suite not found." };
        }

        const maxNights = Math.max(1, Number(room.max_nights ?? 60) || 60);
        const stayCheck = validateSuiteStayEligibility({
          status: room.status ? String(room.status) : "active",
          minNights: Number(room.min_nights ?? 1),
          maxNights,
          nights: dateCheck.nights,
        });

        let available = stayCheck.ok;
        let conflictMessage: string | null = stayCheck.ok
          ? null
          : stayCheck.error ?? "Unavailable";

        if (available) {
          const avail = await checkSuiteAvailability({
            roomId,
            checkIn,
            checkOut,
          });
          available = avail.available;
          if (!avail.available) {
            conflictMessage =
              avail.conflictMessage ||
              "This suite is unavailable for the selected dates.";
          }
        }

        return { roomId, room, available, conflictMessage };
      })
    );

    const foundChecks = suiteChecks.filter((c) => c.room !== null);
    const groupPricing = calculateGroupStayPricing(
      foundChecks.map((c) => ({
        baseNightlyDollars: Number(c.room!.price_per_night),
        roomId: c.roomId,
        checkIn,
        nights: dateCheck.nights,
        paymentPlan,
        ratePlan,
        settings,
        rateRules: revenueConfig.rateRules,
        inputPromoCode: promoCode,
        promoRecord,
      }))
    );
    const pricingByRoomId = new Map(
      foundChecks.map((c, i) => [c.roomId, groupPricing[i]])
    );

    const suiteQuotes = suiteChecks.map((check) => {
        const { roomId, room, available, conflictMessage } = check;
        if (!room) {
          return {
            roomId,
            name: "Unknown Suite",
            category: "",
            image_url: "",
            available: false,
            conflictMessage: "Suite not found.",
            nightlyRateCents: 0,
            subtotalCents: 0,
            taxCents: 0,
            feeCents: 0,
            discountCents: 0,
            totalCents: 0,
            chargeNowCents: 0,
            depositCents: 0,
          };
        }

        const { pricing, dynamic } = pricingByRoomId.get(roomId)!;

        return {
          roomId,
          name: String(room.name ?? "Suite"),
          category: String(room.category ?? "Heritage Suite"),
          image_url: String(room.image_url ?? ""),
          available,
          conflictMessage,
          nightlyRateCents: pricing.nightlyRateCents,
          subtotalCents: pricing.subtotalCents,
          taxCents: pricing.taxCents,
          feeCents: pricing.feeCents,
          discountCents: dynamic.discountCents,
          promoCode: dynamic.promoCode,
          promoLabel: dynamic.promoLabel,
          promoError: dynamic.promoError,
          totalCents: pricing.totalCents,
          chargeNowCents: pricing.chargeNowCents,
          depositCents: pricing.depositCents,
        };
      });

    const allAvailable = suiteQuotes.every((s) => s.available);
    const groupTotalCents = suiteQuotes.reduce((s, q) => s + q.totalCents, 0);
    const groupChargeNowCents = suiteQuotes.reduce(
      (s, q) => s + q.chargeNowCents,
      0
    );
    const groupDiscountCents = suiteQuotes.reduce(
      (s, q) => s + q.discountCents,
      0
    );
    const promoError =
      suiteQuotes.find((q) => "promoError" in q && q.promoError)?.promoError ??
      null;
    const promoLabel =
      suiteQuotes.find((q) => "promoLabel" in q && q.promoLabel)?.promoLabel ??
      null;

    return NextResponse.json({
      success: true,
      checkIn,
      checkOut,
      nights: dateCheck.nights,
      currency: settings.currency || "CAD",
      paymentPlan,
      ratePlan,
      ratePlanLabel: RATE_PLAN_CATALOG[ratePlan].label,
      allAvailable,
      suites: suiteQuotes,
      groupTotalCents,
      groupChargeNowCents,
      groupRemainingCents: Math.max(0, groupTotalCents - groupChargeNowCents),
      groupDiscountCents,
      promoLabel,
      promoError,
      square: extractActiveSquarePublicConfig(settings),
    });
  } catch (err) {
    logger.error("Group quote API error", { error: err });
    return NextResponse.json(
      { error: "Unable to calculate group reservation quote." },
      { status: 500 }
    );
  }
}
