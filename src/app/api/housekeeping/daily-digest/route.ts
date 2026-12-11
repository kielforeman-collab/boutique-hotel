import { NextResponse, type NextRequest } from "next/server";
import { verifyCronSyncBearer } from "@/lib/services/channelService";
import { sendDailyHousekeepingDigest } from "@/lib/services/cleanerNotificationService";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleDigest(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    const authorized = await verifyCronSyncBearer(authHeader);
    if (!authorized) {
      return NextResponse.json(
        { error: "Unauthorized cron token." },
        { status: 401 }
      );
    }

    const result = await sendDailyHousekeepingDigest();
    return NextResponse.json(result);
  } catch (err) {
    logger.error("Daily housekeeping digest cron error", { error: err });
    return NextResponse.json(
      { error: "Daily housekeeping digest failed." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handleDigest(request);
}

export async function POST(request: NextRequest) {
  return handleDigest(request);
}
