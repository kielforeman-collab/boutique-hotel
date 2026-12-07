import "server-only";

import crypto from "node:crypto";
import { normalizeGuestEmail } from "@/lib/services/guestBookingUtils";

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function getGuestTokenSecret(): Buffer {
  const raw =
    process.env.GUEST_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "pender-and-silk-local-dev-guest-secret-v1";
  return crypto
    .createHash("sha256")
    .update(`pender-and-silk:guest-token:${raw}`)
    .digest();
}

function hmacSign(payload: string): string {
  return crypto
    .createHmac("sha256", getGuestTokenSecret())
    .update(payload)
    .digest("base64url");
}

/**
 * Signs a stateless, time-limited HMAC token scoped to a single (bookingId, guestEmail).
 * Allows guests who booked without OAuth to view receipts, pay remaining balances,
 * or cancel their own booking without exposing any IDOR surface.
 */
export function signGuestBookingToken(params: {
  bookingId: string;
  guestEmail: string;
  ttlMs?: number;
}): string {
  const exp = Date.now() + (params.ttlMs ?? TOKEN_TTL_MS);
  const normalizedEmail = normalizeGuestEmail(params.guestEmail);
  const payload = `${params.bookingId}|${normalizedEmail}|${exp}`;
  const sig = hmacSign(payload);
  return `${exp}.${sig}`;
}

/**
 * Verifies a signed guest booking token using constant-time HMAC comparison.
 */
export function verifyGuestBookingToken(params: {
  token: string | null | undefined;
  bookingId: string;
  guestEmail: string | null | undefined;
}): boolean {
  if (!params.token || !params.bookingId || !params.guestEmail) {
    return false;
  }
  const parts = params.token.trim().split(".");
  if (parts.length !== 2) return false;

  const [expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) {
    return false;
  }

  const normalizedEmail = normalizeGuestEmail(params.guestEmail);
  const expectedSig = hmacSign(`${params.bookingId}|${normalizedEmail}|${exp}`);

  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
