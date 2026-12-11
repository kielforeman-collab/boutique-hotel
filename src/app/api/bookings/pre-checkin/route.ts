import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyGuestBookingToken } from "@/lib/guestToken";
import { checkRateLimit, getClientIp } from "@/lib/security";
import {
  isPreCheckinWindowOpen,
  PreArrivalCheckInSchema,
} from "@/lib/services/preCheckinUtils";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit({
      key: `pre-checkin:${ip}`,
      maxRequests: 10,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Too many requests. Please try again in ${rl.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = PreArrivalCheckInSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please complete all required pre-arrival fields.",
        },
        { status: 400 }
      );
    }

    const {
      bookingId,
      guestToken,
      estimatedArrivalTime,
      valetVehiclePlate,
      pillowPreference,
      welcomeBeverage,
      preCheckinNotes,
    } = parsed.data;

    const admin = createAdminClient();
    const { data: booking } = await admin
      .from("bookings")
      .select("id, user_id, guest_email, status, check_out, house_rules_accepted_at")
      .eq("id", bookingId)
      .maybeSingle();

    if (!booking) {
      return NextResponse.json(
        { error: "Reservation not found." },
        { status: 404 }
      );
    }

    // Authorize: HMAC guest token OR signed-in owner OR admin
    let authorized = verifyGuestBookingToken({
      token: guestToken,
      bookingId: String(booking.id),
      guestEmail: booking.guest_email ? String(booking.guest_email) : null,
    });

    if (!authorized) {
      try {
        const supabase = await createClient();
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user) {
          if (booking.user_id && String(booking.user_id) === user.id) {
            authorized = true;
          } else {
            const { data: profile } = await supabase
              .from("profiles")
              .select("role")
              .eq("id", user.id)
              .maybeSingle();
            if (profile?.role === "admin") authorized = true;
          }
        }
      } catch {
        authorized = false;
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "You are not authorized to complete pre-check-in for this stay." },
        { status: 403 }
      );
    }

    // F5b arrival-window guard: confirmed stays only, and the stay must
    // not already be over (rejects cancelled/failed/past stays).
    if (
      !isPreCheckinWindowOpen({
        status: String(booking.status),
        checkOut: booking.check_out ? String(booking.check_out) : null,
        todayStr: new Date().toISOString().slice(0, 10),
      })
    ) {
      return NextResponse.json(
        {
          error:
            "Digital pre-arrival check-in is only available for confirmed upcoming stays.",
        },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, unknown> = {
      pre_checkin_completed_at: nowIso,
      // F5b: repeat edits must not move the original house-rules
      // acceptance timestamp.
      house_rules_accepted_at: booking.house_rules_accepted_at ?? nowIso,
      valet_vehicle_plate: valetVehiclePlate,
      pillow_preference: pillowPreference,
      welcome_beverage: welcomeBeverage,
      pre_checkin_notes: preCheckinNotes,
      updated_at: nowIso,
    };
    if (estimatedArrivalTime) {
      patch.estimated_arrival_time = estimatedArrivalTime;
    }

    const { error: updateErr } = await admin
      .from("bookings")
      .update(patch)
      .eq("id", booking.id);

    if (updateErr) {
      logger.error("Pre-arrival check-in update error", { error: updateErr.message });
      return NextResponse.json(
        { error: "Could not save pre-arrival preferences. Please try again." },
        { status: 500 }
      );
    }

    revalidatePath("/admin/housekeeping");
    revalidatePath("/admin/bookings");
    revalidatePath("/profile");

    return NextResponse.json({
      success: true,
      completedAt: nowIso,
    });
  } catch (err) {
    logger.error("Pre-arrival check-in route error", { error: err });
    return NextResponse.json(
      { error: "Unable to save pre-arrival check-in right now." },
      { status: 500 }
    );
  }
}
