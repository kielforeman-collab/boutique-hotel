import crypto from "node:crypto";
import { normalizeGuestEmail } from "./guestBookingUtils.ts";

/**
 * Pure HMAC token cores (no env/secret access) so sign/verify behaviour —
 * including domain separation between token types — is unit-testable.
 * `src/lib/guestToken.ts` owns secret derivation and wraps these.
 *
 * Every token type signs a payload with a distinct domain separator, so a
 * token minted for one purpose can never verify for another, even though
 * they share one signing secret.
 */

export function hmacSignWithSecret(secret: Buffer, payload: string): string {
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

export function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// --- Guest booking tokens: `${exp}.${sig}` over `bookingId|email|exp` ---

export function signGuestBookingTokenWithSecret(
  secret: Buffer,
  params: { bookingId: string; guestEmail: string; exp: number }
): string {
  const payload = `${params.bookingId}|${normalizeGuestEmail(params.guestEmail)}|${params.exp}`;
  return `${params.exp}.${hmacSignWithSecret(secret, payload)}`;
}

export function verifyGuestBookingTokenWithSecret(
  secret: Buffer,
  params: {
    token: string | null | undefined;
    bookingId: string;
    guestEmail: string | null | undefined;
    nowMs?: number;
  }
): boolean {
  if (!params.token || !params.bookingId || !params.guestEmail) return false;
  const parts = params.token.trim().split(".");
  if (parts.length !== 2) return false;

  const [expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || (params.nowMs ?? Date.now()) > exp) return false;

  const payload = `${params.bookingId}|${normalizeGuestEmail(params.guestEmail)}|${exp}`;
  return timingSafeEqualString(providedSig, hmacSignWithSecret(secret, payload));
}

// --- Waitlist unsubscribe tokens: bare sig, no expiry ---
// CASL unsubscribe links must keep working, so unlike guest booking tokens
// these do not expire. The token only authorizes unsubscribing one waitlist
// entry; it grants no read access.

export function waitlistUnsubscribePayload(params: {
  waitlistId: string;
  guestEmail: string;
}): string {
  return `waitlist-unsubscribe:v1:${params.waitlistId}:${normalizeGuestEmail(params.guestEmail)}`;
}

export function signWaitlistUnsubscribeTokenWithSecret(
  secret: Buffer,
  params: { waitlistId: string; guestEmail: string }
): string {
  return hmacSignWithSecret(secret, waitlistUnsubscribePayload(params));
}

export function verifyWaitlistUnsubscribeTokenWithSecret(
  secret: Buffer,
  params: {
    token: string | null | undefined;
    waitlistId: string;
    guestEmail: string | null | undefined;
  }
): boolean {
  if (!params.token || !params.waitlistId || !params.guestEmail) return false;
  const expected = signWaitlistUnsubscribeTokenWithSecret(secret, {
    waitlistId: params.waitlistId,
    guestEmail: params.guestEmail,
  });
  return timingSafeEqualString(params.token.trim(), expected);
}
