import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { verifyWaitlistUnsubscribeToken } from "@/lib/guestToken";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * B8: signed waitlist unsubscribe (CASL). The link in availability-alert
 * emails carries the waitlist entry id + an HMAC token scoped to that entry
 * and email (domain-separated from guest booking tokens). GET renders a
 * confirmation page for humans clicking from email; POST supports RFC 8058
 * one-click unsubscribe from mail clients. Invalid id/token pairs get one
 * generic response that does not reveal whether the entry exists.
 */

function htmlPage(title: string, message: string, status: number): NextResponse {
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title></head>
<body style="font-family:Georgia,serif;background:#FAF7F2;color:#0D1E34;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0;padding:24px;box-sizing:border-box">
<main style="max-width:480px;text-align:center">
<h1 style="font-size:24px;margin:0 0 12px 0">${title}</h1>
<p style="font-size:15px;line-height:24px;color:#44474D;margin:0">${message}</p>
</main>
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

async function processUnsubscribe(
  request: NextRequest,
  id: string,
  token: string
): Promise<{ ok: boolean; rateLimited: boolean; retryAfterSeconds?: number }> {
  const ip = getClientIp(request);
  const rl = await checkRateLimit({
    key: `waitlist-unsubscribe:${ip}`,
    maxRequests: 20,
    windowMs: 10 * 60_000,
  });
  if (!rl.allowed) {
    return { ok: false, rateLimited: true, retryAfterSeconds: rl.retryAfterSeconds };
  }

  if (!id || !token) return { ok: false, rateLimited: false };

  const admin = createAdminClient();
  const { data: entry } = await admin
    .from("availability_waitlist")
    .select("id, guest_email, status")
    .eq("id", id)
    .maybeSingle();

  const valid =
    entry != null &&
    verifyWaitlistUnsubscribeToken({
      token,
      waitlistId: String(entry.id),
      guestEmail: entry.guest_email ? String(entry.guest_email) : null,
    });

  if (!valid) return { ok: false, rateLimited: false };

  if (String(entry.status) !== "unsubscribed") {
    const { error } = await admin
      .from("availability_waitlist")
      .update({ status: "unsubscribed" })
      .eq("id", entry.id);
    if (error) {
      logger.error("Waitlist unsubscribe update error", { error: error.message });
      return { ok: false, rateLimited: false };
    }
  }

  return { ok: true, rateLimited: false };
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const result = await processUnsubscribe(
      request,
      (searchParams.get("id") || "").trim(),
      (searchParams.get("token") || "").trim()
    );

    if (result.rateLimited) {
      return htmlPage(
        "Please try again shortly",
        `Too many requests. Please try again in ${result.retryAfterSeconds}s.`,
        429
      );
    }
    if (!result.ok) {
      return htmlPage(
        "Link not recognized",
        "This unsubscribe link is invalid or has expired. If you keep receiving waitlist emails, please contact the hotel and we will remove you.",
        400
      );
    }
    return htmlPage(
      "You're unsubscribed",
      "You have been removed from the waitlist and will not receive further availability alerts for these dates.",
      200
    );
  } catch (err) {
    logger.error("GET /api/waitlist/unsubscribe error", { error: err });
    return htmlPage(
      "Something went wrong",
      "We could not process your unsubscribe right now. Please try again later.",
      500
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    let id = (searchParams.get("id") || "").trim();
    let token = (searchParams.get("token") || "").trim();

    if (!id || !token) {
      try {
        const body = (await request.json()) as Record<string, unknown>;
        id = id || String(body.id ?? "").trim();
        token = token || String(body.token ?? "").trim();
      } catch {
        // One-click POSTs carry params in the URL; body is optional.
      }
    }

    const result = await processUnsubscribe(request, id, token);

    if (result.rateLimited) {
      return NextResponse.json(
        { error: `Too many requests. Please try again in ${result.retryAfterSeconds}s.` },
        { status: 429 }
      );
    }
    if (!result.ok) {
      return NextResponse.json(
        { error: "This unsubscribe link is invalid or has expired." },
        { status: 400 }
      );
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    logger.error("POST /api/waitlist/unsubscribe error", { error: err });
    return NextResponse.json(
      { error: "Unable to process unsubscribe right now." },
      { status: 500 }
    );
  }
}
