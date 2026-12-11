import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseAndValidateStayDates } from "../pricing.ts";

// Audit #2 D5: yesterday check-in grace is an admin option, default on.
describe("pricing parseAndValidateStayDates yesterday grace (audit #2 D5)", () => {
  // 2026-12-12T04:00:00Z is still 2026-12-11 evening in Vancouver.
  const nowMs = Date.UTC(2026, 11, 12, 4, 0, 0);

  it("allows yesterday (UTC) check-in when grace is on (default)", () => {
    const res = parseAndValidateStayDates("2026-12-11", "2026-12-13", {
      nowMs,
    });
    assert.equal(res.ok, true);
    const explicit = parseAndValidateStayDates("2026-12-11", "2026-12-13", {
      nowMs,
      yesterdayGrace: true,
    });
    assert.equal(explicit.ok, true);
  });

  it("rejects yesterday (UTC) check-in when grace is off", () => {
    const res = parseAndValidateStayDates("2026-12-11", "2026-12-13", {
      nowMs,
      yesterdayGrace: false,
    });
    assert.equal(res.ok, false);
  });

  it("still allows today and rejects older dates in both modes", () => {
    for (const yesterdayGrace of [true, false]) {
      assert.equal(
        parseAndValidateStayDates("2026-12-12", "2026-12-13", {
          nowMs,
          yesterdayGrace,
        }).ok,
        true
      );
      assert.equal(
        parseAndValidateStayDates("2026-12-10", "2026-12-13", {
          nowMs,
          yesterdayGrace,
        }).ok,
        false
      );
    }
  });

  it("allowPastCheckIn still bypasses the past check entirely", () => {
    const res = parseAndValidateStayDates("2026-12-01", "2026-12-03", {
      nowMs,
      yesterdayGrace: false,
      allowPastCheckIn: true,
    });
    assert.equal(res.ok, true);
  });
});
