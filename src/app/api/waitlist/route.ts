import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { CreateWaitlistSchema } from "@/lib/types/operations";
import { parseAndValidateStayDates } from "@/lib/services/pricing";
import { normalizeWaitlistEmail } from "@/lib/services/waitlistUtils";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit({
      key: `waitlist-join:${ip}`,
      maxRequests: 6,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many waitlist requests. Please try again in ${rl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = CreateWaitlistSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message || "Please enter valid waitlist details.",
        },
        { status: 400 }
      );
    }

    const { roomId, guestName, guestEmail, checkIn, checkOut } = parsed.data;
    const normalizedEmail = normalizeWaitlistEmail(guestEmail);

    const admin = createAdminClient();
    const { data: room } = await admin
      .from("rooms")
      .select("id, name, max_nights")
      .eq("id", roomId)
      .maybeSingle();

    if (!room) {
      return NextResponse.json({ error: "Suite not found." }, { status: 404 });
    }

    const maxNights = Math.max(1, Number(room.max_nights ?? 60) || 60);
    const settings = await getPublicHotelSettings();
    const dateCheck = parseAndValidateStayDates(checkIn, checkOut, {
      maxNights,
      yesterdayGrace: settings.allow_yesterday_checkin_grace,
    });
    if (!dateCheck.ok) {
      return NextResponse.json({ error: dateCheck.error }, { status: 400 });
    }

    // Check existing active entry (works consistently across both Postgres and Local Dev Mode)
    const { data: existing } = await admin
      .from("availability_waitlist")
      .select("id")
      .eq("room_id", roomId)
      .eq("guest_email", normalizedEmail)
      .eq("check_in", checkIn)
      .eq("check_out", checkOut)
      .eq("status", "active")
      .maybeSingle();

    // B8: new and duplicate signups return an indistinguishable response so
    // the endpoint cannot be used to probe whether an email is waitlisted
    // for specific dates. No id, no alreadySubscribed flag.
    if (existing) {
      return NextResponse.json({ success: true });
    }

    const { error } = await admin
      .from("availability_waitlist")
      .insert({
        room_id: roomId,
        guest_name: guestName,
        guest_email: normalizedEmail,
        check_in: checkIn,
        check_out: checkOut,
        status: "active",
        notified_at: null,
        created_at: new Date().toISOString(),
      });

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ success: true });
      }
      logger.error("Waitlist insert error", { error: error.message });
      return NextResponse.json(
        { error: "Could not join the waitlist right now. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    logger.error("Waitlist API route error", { error: err });
    return NextResponse.json(
      { error: "Could not join the waitlist right now. Please try again." },
      { status: 500 }
    );
  }
}
