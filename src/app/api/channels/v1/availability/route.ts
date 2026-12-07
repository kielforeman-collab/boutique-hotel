import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import { getSuiteBlockedRanges } from "@/lib/services/availabilityService";
import { verifyChannelApiBearer } from "@/lib/services/channelService";
import { addIsoDays } from "@/lib/services/calendarUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const authorized = await verifyChannelApiBearer(
      request.headers.get("authorization")
    );
    if (!authorized) {
      return NextResponse.json(
        { error: "Unauthorized. Provide a valid Bearer Channel Manager API key." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const todayIso = new Date().toISOString().slice(0, 10);
    const fromDate = searchParams.get("from") || todayIso;
    const toDate = searchParams.get("to") || addIsoDays(fromDate, 90);
    const roomIdFilter = searchParams.get("roomId");

    const admin = createAdminClient();
    let roomsQuery = admin
      .from("rooms")
      .select("id, name, category, price_per_night, capacity");
    if (roomIdFilter) {
      roomsQuery = roomsQuery.eq("id", roomIdFilter);
    }

    const [settings, roomsRes] = await Promise.all([
      getPublicHotelSettings(),
      roomsQuery.order("created_at", { ascending: false }),
    ]);

    if (roomsRes.error) {
      return NextResponse.json(
        { error: roomsRes.error.message },
        { status: 500 }
      );
    }

    const suites = await Promise.all(
      (roomsRes.data ?? []).map(async (r, idx) => {
        const blocked = await getSuiteBlockedRanges({
          roomId: String(r.id),
          fromDate,
          toDate,
          skipExpireHolds: idx > 0,
        });
        return {
          roomId: String(r.id),
          name: String(r.name),
          category: String(r.category ?? "Luxury"),
          capacity: Number(r.capacity ?? 2),
          nightlyRateDollars: Number(r.price_per_night),
          currency: settings.currency,
          blockedRanges: blocked.map((b) => ({
            checkIn: b.checkIn,
            checkOut: b.checkOut,
            kind: b.kind,
          })),
        };
      })
    );

    return NextResponse.json({
      property: {
        name: settings.hotel_name,
        address: settings.contact_address,
        currency: settings.currency,
        timezone: settings.timezone,
        checkinHour: settings.checkin_hour,
        checkoutHour: settings.checkout_hour,
      },
      window: { from: fromDate, to: toDate },
      suites,
    });
  } catch (err) {
    console.error("Channel API availability error:", err);
    return NextResponse.json(
      { error: "Failed to load availability." },
      { status: 500 }
    );
  }
}
