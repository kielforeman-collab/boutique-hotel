/**
 * Pure rate-limit decision logic (audit #2 B9 / Dec 7 A5).
 *
 * The shared store is Postgres (`check_and_increment_rate_limit` RPC,
 * migration 20261227); Local Dev Mode emulates it in the adapter. Both
 * implement the fixed-window semantics described by
 * `evaluateRateLimitWindow` here so the behaviour is unit-testable and
 * identical across environments.
 */

export interface RateLimitVerdict {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Client IP extraction with spoof-resistant precedence: platform-set
 * headers first (`x-real-ip`, `x-vercel-forwarded-for` — overwritten by
 * Vercel's edge), then the client-influenced `x-forwarded-for` chain.
 */
export function extractClientIp(headers: {
  get(name: string): string | null;
}): string {
  for (const name of ["x-real-ip", "x-vercel-forwarded-for", "x-forwarded-for"]) {
    const value = headers.get(name);
    if (!value) continue;
    const first = value.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/** RPC windows are whole seconds; round up so limits never shrink. */
export function rateLimitWindowSeconds(windowMs: number): number {
  return Math.max(1, Math.ceil(windowMs / 1000));
}

export interface RateLimitWindowState {
  windowStartMs: number;
  requestCount: number;
  expiresAtMs: number;
}

/**
 * One fixed-window hit, mirroring the RPC: an absent or expired window
 * restarts at count 1; a live window increments (even when over the cap,
 * so the window never extends); over-cap hits report seconds until expiry.
 */
export function evaluateRateLimitWindow(params: {
  existing: RateLimitWindowState | null;
  nowMs: number;
  maxRequests: number;
  windowSeconds: number;
}): { verdict: RateLimitVerdict; next: RateLimitWindowState } {
  const { existing, nowMs, maxRequests, windowSeconds } = params;

  if (!existing || existing.expiresAtMs <= nowMs) {
    const next: RateLimitWindowState = {
      windowStartMs: nowMs,
      requestCount: 1,
      expiresAtMs: nowMs + windowSeconds * 1000,
    };
    return {
      verdict: {
        allowed: next.requestCount <= maxRequests,
        retryAfterSeconds:
          next.requestCount <= maxRequests ? 0 : windowSeconds,
      },
      next,
    };
  }

  const next: RateLimitWindowState = {
    ...existing,
    requestCount: existing.requestCount + 1,
  };
  if (next.requestCount > maxRequests) {
    return {
      verdict: {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((existing.expiresAtMs - nowMs) / 1000)
        ),
      },
      next,
    };
  }
  return { verdict: { allowed: true, retryAfterSeconds: 0 }, next };
}

/** Parse the RPC's jsonb verdict; null on anything malformed. */
export function mapRateLimitRpcResult(data: unknown): RateLimitVerdict | null {
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  if (typeof record.allowed !== "boolean") return null;
  const retry = Number(record.retry_after_seconds ?? 0);
  return {
    allowed: record.allowed,
    retryAfterSeconds: Number.isFinite(retry)
      ? Math.max(0, Math.floor(retry))
      : 0,
  };
}
