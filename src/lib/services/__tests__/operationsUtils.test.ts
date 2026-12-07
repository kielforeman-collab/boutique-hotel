import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildBookingCancelledEmail,
  buildBookingConfirmedEmail,
  buildPreArrivalEmail,
  escapeEmailHtml,
} from "../emailUtils.ts";
import { computeDailyHousekeepingBoard } from "../housekeepingUtils.ts";

describe("operationsUtils", () => {
  it("escapes HTML payloads and renders complete confirmation, cancellation, and pre-arrival emails", () => {
    assert.equal(
      escapeEmailHtml(`<script>alert("x")</script>`),
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );

    const ctx = {
      hotelName: "Pender & Silk",
      hotelAddress: "142 East Pender St, Vancouver, BC V6A 1T3",
      hotelPhone: "+1 604 555 0142",
      hotelEmail: "concierge@penderandsilk.ca",
      checkinHour: 15,
      checkoutHour: 11,
      freeCancellationHours: 24,
      confirmationCode: "PS-9K4M2B",
      guestName: `Claire <O'Connor>`,
      suiteName: "Harbour View King Suite",
      checkIn: "2026-12-18",
      checkOut: "2026-12-20",
      nights: 2,
      currency: "CAD",
      totalCents: 64000,
      paidCents: 32000,
      promoCode: "DIRECT10",
      discountCents: 6400,
      specialRequests: `Extra feather pillows & <early> arrival`,
      estimatedArrivalTime: "3:00 PM – 4:00 PM",
      lineItems: [
        { id: "room", name: "Suite Accommodation", kind: "room" as const, amountCents: 55172 },
        { id: "gst", name: "GST", kind: "tax" as const, rate: 0.05, amountCents: 2759 },
        { id: "pst", name: "BC PST", kind: "tax" as const, rate: 0.08, amountCents: 4414 },
        { id: "mrdt", name: "MRDT", kind: "fee" as const, rate: 0.03, amountCents: 1655 },
      ],
      manageUrl: "https://penderandsilk.ca/manage-booking?code=PS-9K4M2B",
      folioUrl: "https://penderandsilk.ca/folio/abc?token=sig",
    };

    const confirmed = buildBookingConfirmedEmail(ctx);
    assert.match(confirmed.subject, /PS-9K4M2B/);
    assert.ok(!confirmed.html.includes("<O'Connor>"));
    assert.ok(confirmed.html.includes("Claire &lt;O&#39;Connor&gt;"));
    assert.ok(confirmed.html.includes("DIRECT10"));
    assert.ok(confirmed.html.includes("CAD $320.00"));
    assert.ok(confirmed.text.includes("Remaining Balance: CAD $320.00"));

    const cancelled = buildBookingCancelledEmail({
      ...ctx,
      refundedCents: 32000,
      retainedDepositCents: 0,
    });
    assert.match(cancelled.subject, /Cancelled: PS-9K4M2B/);
    assert.ok(cancelled.html.includes("CAD $320.00"));

    const preArrival = buildPreArrivalEmail(ctx);
    assert.match(preArrival.subject, /Preparing for Your Arrival/);
    assert.ok(preArrival.html.includes("3:00 PM – 4:00 PM"));
  });

  it("detects back-to-back turnovers, flags dirty arrivals at risk, and prioritizes board ordering", () => {
    const { items, summary } = computeDailyHousekeepingBoard({
      todayStr: "2026-12-18",
      rooms: [
        {
          id: "r1",
          room_number: "PH-01",
          name: "The Laurentian Penthouse",
          housekeeping_status: "clean",
        },
        {
          id: "r2",
          room_number: "804",
          name: "Harbour View King Suite",
          housekeeping_status: "dirty",
        },
        {
          id: "r3",
          room_number: "502",
          name: "Courtyard Studio",
          housekeeping_status: "inspecting",
        },
      ],
      bookings: [
        {
          id: "b-dep",
          room_id: "r2",
          confirmation_code: "PS-OLD001",
          guest_name: "Exiting Guest",
          check_in: "2026-12-16",
          check_out: "2026-12-18",
          status: "checked_in",
        },
        {
          id: "b-arr",
          room_id: "r2",
          confirmation_code: "PS-NEW002",
          guest_name: "Incoming Guest",
          estimated_arrival_time: "3:00 PM",
          check_in: "2026-12-18",
          check_out: "2026-12-20",
          status: "confirmed",
        },
        {
          id: "b-inhouse",
          room_id: "r1",
          confirmation_code: "PS-STAY03",
          guest_name: "In-House Guest",
          check_in: "2026-12-17",
          check_out: "2026-12-21",
          status: "checked_in",
        },
      ],
    });

    assert.equal(summary.totalSuites, 3);
    assert.equal(summary.turnoversToday, 1);
    assert.equal(summary.arrivalsToday, 1);
    assert.equal(summary.departuresToday, 1);
    assert.equal(summary.arrivalsAtRisk, 1);
    assert.equal(items[0].roomId, "r2");
    assert.equal(items[0].movement, "back_to_back_turnover");
    assert.equal(items[0].arrivalAtRisk, true);
    assert.equal(items[1].roomId, "r1");
    assert.equal(items[1].movement, "in_house");
    assert.equal(items[2].roomId, "r3");
    assert.equal(items[2].movement, "vacant");
  });
});
