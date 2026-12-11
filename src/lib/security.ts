import "server-only";

import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { logger } from "@/lib/logger";
import {
  extractClientIp,
  mapRateLimitRpcResult,
  rateLimitWindowSeconds,
  type RateLimitVerdict,
} from "@/lib/services/rateLimitUtils";

/**
 * Resolves a trusted origin for payment redirect URLs without trusting spoofable X-Forwarded-Host headers.
 */
export function getTrustedOrigin(
  request: NextRequest,
  configuredWebhookUrl?: string
): string {
  // 1. If admin has configured a verified HTTPS webhook URL, reuse its exact origin
  if (configuredWebhookUrl && configuredWebhookUrl.startsWith("https://")) {
    try {
      return new URL(configuredWebhookUrl).origin;
    } catch {
      // fall through
    }
  }

  // 2. Prefer Next.js parsed request.nextUrl.origin (derived from server host, not raw X-Forwarded-Host)
  const nextOrigin = request.nextUrl.origin;
  if (
    nextOrigin.startsWith("https://") ||
    nextOrigin.startsWith("http://localhost:") ||
    nextOrigin.startsWith("http://127.0.0.1:")
  ) {
    return nextOrigin;
  }

  // 3. Fallback to Vercel deployment URL if present
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }

  return nextOrigin;
}

/**
 * Generates a deterministic RFC-4122-formatted UUID string from arbitrary seed text.
 * Used for retry-safe Square refund idempotency keys stored in UUID columns.
 */
export function deterministicUuid(seed: string): string {
  const hash = crypto.createHash("sha256").update(seed).digest();
  // Set version 5 (0101) and variant (10xx) bits for strict UUID column compliance
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Client IP for rate-limit keys. Prefers platform-set headers
 * (x-real-ip / x-vercel-forwarded-for) over the spoofable
 * x-forwarded-for chain (audit #2 B9).
 */
export function getClientIp(request: NextRequest): string {
  return extractClientIp(request.headers);
}

/**
 * Shared fixed-window rate limiter backed by Postgres
 * (check_and_increment_rate_limit RPC, migration 20261227), replacing the
 * per-instance in-memory Map whose effective limit scaled with Vercel
 * instance count (audit #2 B9 / Dec 7 A5). Local Dev Mode emulates the
 * RPC in the adapter, so zero-env local dev keeps working.
 *
 * Fails OPEN on store errors: a rate-limiter outage must not take
 * bookings down. The failure is logged for visibility.
 */
export async function checkRateLimit(params: {
  key: string;
  maxRequests: number;
  windowMs: number;
}): Promise<RateLimitVerdict> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc(
      "check_and_increment_rate_limit",
      {
        p_key: params.key,
        p_max: params.maxRequests,
        p_window_seconds: rateLimitWindowSeconds(params.windowMs),
      }
    );
    if (error) throw new Error(error.message);
    const verdict = mapRateLimitRpcResult(data);
    if (!verdict) throw new Error("Malformed rate-limit RPC result");
    return verdict;
  } catch (err) {
    logger.warn("Rate limiter unavailable; failing open", {
      key: params.key,
      error: err instanceof Error ? err.message : String(err),
    });
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
