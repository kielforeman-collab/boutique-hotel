import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyCronSyncBearer } from "@/lib/services/channelService";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import { sendPreArrivalEmail } from "@/lib/services/emailService";
import { isBookingEligibleForPreArrivalCron } from "@/lib/services/preCheckinUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getTodayInTimezone(timezone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC
  }
  return new Date().toISOString().slice(0, 10);
}

async function handlePreArrivalCron(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const authorized = await verifyCronSyncBearer(authHeader);
    if (!authorized) {
      return NextResponse.json(
        { error: "Unauthorized cron token." },
        { status: 401 }
      );
    }

    const admin = createAdminClient();
    const settings = await getPublicHotelSettings();
    const todayStr = getTodayInTimezone(settings.timezone || "America/Vancouver");

    const { data: bookings, error } = await admin
      .from("bookings")
      .select("id, status, check_in, pre_arrival_email_sent_at")
      .eq("status", "confirmed")
      .gte("check_in", todayStr);

    if (error) {
      console.error("Pre-arrival cron query error:", error.message);
      return NextResponse.json(
        { error: "Failed to load upcoming bookings." },
        { status: 500 }
      );
    }

    let sentCount = 0;
    let skippedCount = 0;
    const nowIso = new Date().toISOString();

    for (const row of (bookings ?? []) as Array<Record<string, unknown>>) {
      const eligible = isBookingEligibleForPreArrivalCron({
        status: String(row.status || ""),
        checkIn: String(row.check_in || "").slice(0, 10),
        todayStr,
        preArrivalEmailSentAt: row.pre_arrival_email_sent_at
          ? String(row.pre_arrival_email_sent_at)
          : null,
      });
      if (!eligible) {
        skippedCount += 1;
        continue;
      }

      // Atomically claim pre_arrival_email_sent_at so concurrent cron runs never double-send
      const { data: claimed } = await admin
        .from("bookings")
        .update({ pre_arrival_email_sent_at: nowIso })
        .eq("id", String(row.id))
        .is("pre_arrival_email_sent_at", null)
        .select("id")
        .maybeSingle();

      if (!claimed) {
        skippedCount += 1;
        continue;
      }

      const res = await sendPreArrivalEmail(String(row.id));
      if (res.success) {
        sentCount += 1;
      }
    }

    return NextResponse.json({
      success: true,
      todayStr,
      sentCount,
      skippedCount,
    });
  } catch (err) {
    console.error("Pre-arrival cron error:", err);
    return NextResponse.json(
      { error: "Pre-arrival email cron failed." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handlePreArrivalCron(request);
}

export async function POST(request: NextRequest) {
  return handlePreArrivalCron(request);
}
