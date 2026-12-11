import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  evaluateRateLimitWindow,
  extractClientIp,
  mapRateLimitRpcResult,
  rateLimitWindowSeconds,
} from "../rateLimitUtils.ts";

function headers(map: Record<string, string>) {
  return {
    get(name: string) {
      return map[name.toLowerCase()] ?? null;
    },
  };
}

describe("rateLimitUtils (audit #2 B9)", () => {
  it("prefers platform-set IP headers over spoofable x-forwarded-for (B9)", () => {
    assert.equal(
      extractClientIp(
        headers({
          "x-real-ip": "203.0.113.7",
          "x-vercel-forwarded-for": "198.51.100.2",
          "x-forwarded-for": "192.0.2.1, 10.0.0.1",
        })
      ),
      "203.0.113.7"
    );
    assert.equal(
      extractClientIp(
        headers({
          "x-vercel-forwarded-for": "198.51.100.2, 10.0.0.9",
          "x-forwarded-for": "192.0.2.1",
        })
      ),
      "198.51.100.2"
    );
    assert.equal(
      extractClientIp(headers({ "x-forwarded-for": " 192.0.2.1 , 10.0.0.1" })),
      "192.0.2.1"
    );
    assert.equal(extractClientIp(headers({})), "unknown");
    assert.equal(
      extractClientIp(headers({ "x-real-ip": "  ", "x-forwarded-for": "" })),
      "unknown"
    );
  });

  it("converts windows to whole seconds without shrinking them (B9)", () => {
    assert.equal(rateLimitWindowSeconds(60_000), 60);
    assert.equal(rateLimitWindowSeconds(5 * 60_000), 300);
    assert.equal(rateLimitWindowSeconds(1500), 2);
    assert.equal(rateLimitWindowSeconds(0), 1);
  });

  it("allows up to the cap, then blocks with retry-after (B9)", () => {
    const start = 1_000_000;
    let state = null;
    for (let i = 0; i < 3; i++) {
      const result = evaluateRateLimitWindow({
        existing: state,
        nowMs: start + i * 1000,
        maxRequests: 3,
        windowSeconds: 60,
      });
      assert.equal(result.verdict.allowed, true);
      assert.equal(result.verdict.retryAfterSeconds, 0);
      state = result.next;
    }
    const blocked = evaluateRateLimitWindow({
      existing: state,
      nowMs: start + 10_000,
      maxRequests: 3,
      windowSeconds: 60,
    });
    assert.equal(blocked.verdict.allowed, false);
    assert.equal(blocked.verdict.retryAfterSeconds, 50);
    // Over-cap hits still count but never extend the window.
    assert.equal(blocked.next.requestCount, 4);
    assert.equal(blocked.next.expiresAtMs, start + 60_000);
  });

  it("restarts the window after expiry (B9)", () => {
    const start = 1_000_000;
    const expired = {
      windowStartMs: start,
      requestCount: 99,
      expiresAtMs: start + 60_000,
    };
    const result = evaluateRateLimitWindow({
      existing: expired,
      nowMs: start + 60_000,
      maxRequests: 3,
      windowSeconds: 60,
    });
    assert.equal(result.verdict.allowed, true);
    assert.equal(result.next.requestCount, 1);
    assert.equal(result.next.windowStartMs, start + 60_000);
  });

  it("maps RPC verdicts and rejects malformed results (B9)", () => {
    assert.deepEqual(
      mapRateLimitRpcResult({ allowed: true, retry_after_seconds: 0 }),
      { allowed: true, retryAfterSeconds: 0 }
    );
    assert.deepEqual(
      mapRateLimitRpcResult({ allowed: false, retry_after_seconds: 42 }),
      { allowed: false, retryAfterSeconds: 42 }
    );
    assert.equal(mapRateLimitRpcResult(null), null);
    assert.equal(mapRateLimitRpcResult({ allowed: "yes" }), null);
    assert.equal(mapRateLimitRpcResult("allowed"), null);
  });
});
