import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computePaymentRefundable,
  mapSquareRefundStatus,
  planGroupChargeCompensation,
  planGroupDashboardRefund,
  resolveCancelFailureRecovery,
  resolveCapturedMoneyForRollback,
  resolveChargeIdempotency,
  resolveGroupChargeIdempotency,
  resolveGroupWebhookReconciliation,
  resolveLedgerPaymentStatus,
  resolvePromoClaimOutcome,
  resolvePromoClaimRelease,
  resolveRefundPaymentStatus,
  resolveVoucherDisputeAction,
  resolveVoucherLedgerFailure,
  resolveVoucherPurchaseIdempotency,
  resolveWebhookClaim,
  WEBHOOK_RECEIVED_RECLAIM_MS,
  shouldRotateIdempotencyKey,
  verifySquarePaymentAmount,
} from "../paymentUtils.ts";

describe("resolveChargeIdempotency (audit A4/B5)", () => {
  const completedPayment = {
    booking_id: "booking-1",
    status: "completed",
    receipt_url: "https://square.example/receipt",
  };
  const booking = {
    user_id: "user-1",
    guest_email: "Guest@Example.ca",
    confirmation_code: "PS-ABC234",
  };

  it("proceeds when the idempotency key is new", () => {
    assert.deepEqual(
      resolveChargeIdempotency({
        existingPayment: null,
        existingBooking: null,
        requesterUserId: null,
        requesterEmail: "guest@example.ca",
      }),
      { kind: "proceed" }
    );
  });

  it("replays a completed charge for the signed-in owner", () => {
    assert.deepEqual(
      resolveChargeIdempotency({
        existingPayment: completedPayment,
        existingBooking: booking,
        requesterUserId: "user-1",
        requesterEmail: "someone-else@example.ca",
      }),
      {
        kind: "replay-completed",
        bookingId: "booking-1",
        confirmationCode: "PS-ABC234",
        emailForToken: "Guest@Example.ca",
        receiptUrl: "https://square.example/receipt",
      }
    );
  });

  it("replays a completed charge for the guest email owner, case-insensitively", () => {
    const decision = resolveChargeIdempotency({
      existingPayment: completedPayment,
      existingBooking: booking,
      requesterUserId: null,
      requesterEmail: "guest@example.ca",
    });
    assert.equal(decision.kind, "replay-completed");
  });

  it("never replays another session's booking (A4)", () => {
    assert.deepEqual(
      resolveChargeIdempotency({
        existingPayment: completedPayment,
        existingBooking: booking,
        requesterUserId: "user-2",
        requesterEmail: "attacker@example.ca",
      }),
      { kind: "reject-foreign" }
    );
  });

  it("rejects when the payment's booking row is missing", () => {
    assert.deepEqual(
      resolveChargeIdempotency({
        existingPayment: completedPayment,
        existingBooking: null,
        requesterUserId: "user-1",
        requesterEmail: "guest@example.ca",
      }),
      { kind: "reject-foreign" }
    );
  });

  it("rejects a still-pending charge instead of creating a duplicate hold (B5)", () => {
    assert.deepEqual(
      resolveChargeIdempotency({
        existingPayment: { booking_id: "booking-1", status: "pending" },
        existingBooking: booking,
        requesterUserId: "user-1",
        requesterEmail: "guest@example.ca",
      }),
      { kind: "reject-pending" }
    );
  });

  it("lets a failed prior attempt fall through to a fresh charge", () => {
    for (const status of ["failed", "canceled"]) {
      assert.deepEqual(
        resolveChargeIdempotency({
          existingPayment: { booking_id: "booking-1", status },
          existingBooking: booking,
          requesterUserId: "user-1",
          requesterEmail: "guest@example.ca",
        }),
        { kind: "proceed" }
      );
    }
  });
});

describe("resolveLedgerPaymentStatus (webhook monotonic guard)", () => {
  it("completes a pending payment with no refunds", () => {
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "COMPLETED",
        currentStatus: "pending",
        refundedCents: 0,
        amountCents: 50_000,
      }),
      "completed"
    );
  });

  it("marks partial and full refunds on completion", () => {
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "COMPLETED",
        currentStatus: "completed",
        refundedCents: 10_000,
        amountCents: 50_000,
      }),
      "partially_refunded"
    );
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "COMPLETED",
        currentStatus: "completed",
        refundedCents: 50_000,
        amountCents: 50_000,
      }),
      "refunded"
    );
  });

  it("never overwrites a refunded ledger row", () => {
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "COMPLETED",
        currentStatus: "refunded",
        refundedCents: 0,
        amountCents: 50_000,
      }),
      undefined
    );
  });

  it("fails/cancels only from pending, never downgrades completed", () => {
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "FAILED",
        currentStatus: "pending",
        refundedCents: 0,
        amountCents: 50_000,
      }),
      "failed"
    );
    assert.equal(
      resolveLedgerPaymentStatus({
        squareStatus: "CANCELED",
        currentStatus: "pending",
        refundedCents: 0,
        amountCents: 50_000,
      }),
      "canceled"
    );
    for (const currentStatus of ["completed", "partially_refunded", "refunded"]) {
      assert.equal(
        resolveLedgerPaymentStatus({
          squareStatus: "FAILED",
          currentStatus,
          refundedCents: 0,
          amountCents: 50_000,
        }),
        undefined
      );
    }
  });

  it("ignores intermediate Square statuses", () => {
    for (const squareStatus of ["APPROVED", "PENDING", ""]) {
      assert.equal(
        resolveLedgerPaymentStatus({
          squareStatus,
          currentStatus: "pending",
          refundedCents: 0,
          amountCents: 50_000,
        }),
        undefined
      );
    }
  });
});

describe("mapSquareRefundStatus / resolveRefundPaymentStatus", () => {
  it("maps Square refund statuses", () => {
    assert.equal(mapSquareRefundStatus("COMPLETED"), "completed");
    assert.equal(mapSquareRefundStatus("FAILED"), "failed");
    assert.equal(mapSquareRefundStatus("REJECTED"), "rejected");
    assert.equal(mapSquareRefundStatus("PENDING"), "pending");
    assert.equal(mapSquareRefundStatus(undefined), "pending");
  });

  it("resolves refunded vs partially_refunded by total", () => {
    assert.equal(resolveRefundPaymentStatus(50_000, 50_000), "refunded");
    assert.equal(resolveRefundPaymentStatus(60_000, 50_000), "refunded");
    assert.equal(
      resolveRefundPaymentStatus(10_000, 50_000),
      "partially_refunded"
    );
    assert.equal(resolveRefundPaymentStatus(10_000, null), "partially_refunded");
  });
});

describe("computePaymentRefundable", () => {
  it("counts the larger of reported and reserved refunds", () => {
    assert.deepEqual(
      computePaymentRefundable({
        amountCents: 50_000,
        refundedCents: 10_000,
        reservedCents: 25_000,
      }),
      { alreadyReservedCents: 25_000, refundableCents: 25_000 }
    );
    assert.deepEqual(
      computePaymentRefundable({
        amountCents: 50_000,
        refundedCents: 40_000,
        reservedCents: 25_000,
      }),
      { alreadyReservedCents: 40_000, refundableCents: 10_000 }
    );
  });

  it("never goes negative when over-reserved", () => {
    assert.deepEqual(
      computePaymentRefundable({
        amountCents: 50_000,
        refundedCents: 50_000,
        reservedCents: 60_000,
      }),
      { alreadyReservedCents: 60_000, refundableCents: 0 }
    );
  });
});

describe("resolveCancelFailureRecovery (audit B2)", () => {
  it("rolls back to confirmed only when nothing was refunded", () => {
    assert.equal(resolveCancelFailureRecovery(0), "rollback-to-confirmed");
    assert.equal(resolveCancelFailureRecovery(1), "needs-admin-recovery");
    assert.equal(
      resolveCancelFailureRecovery(25_000),
      "needs-admin-recovery"
    );
  });
});

describe("verifySquarePaymentAmount (audit #2 A2)", () => {
  it("accepts exact amount and currency (bigint from Square SDK)", () => {
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: { amount: BigInt(25000), currency: "CAD" },
        expectedAmountCents: 25000,
        expectedCurrency: "CAD",
      }),
      { ok: true }
    );
  });

  it("rejects a replayed small payment claimed as a large voucher", () => {
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: { amount: BigInt(2500), currency: "CAD" },
        expectedAmountCents: 500000,
        expectedCurrency: "CAD",
      }),
      { ok: false, reason: "amount-mismatch" }
    );
  });

  it("rejects currency mismatch case-insensitively", () => {
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: { amount: 25000, currency: "usd" },
        expectedAmountCents: 25000,
        expectedCurrency: "CAD",
      }),
      { ok: false, reason: "currency-mismatch" }
    );
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: { amount: 25000, currency: "cad" },
        expectedAmountCents: 25000,
        expectedCurrency: "CAD",
      }),
      { ok: true }
    );
  });

  it("rejects missing amountMoney", () => {
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: null,
        expectedAmountCents: 25000,
        expectedCurrency: "CAD",
      }),
      { ok: false, reason: "missing" }
    );
    assert.deepEqual(
      verifySquarePaymentAmount({
        amountMoney: { currency: "CAD" },
        expectedAmountCents: 25000,
        expectedCurrency: "CAD",
      }),
      { ok: false, reason: "missing" }
    );
  });
});

describe("resolveVoucherPurchaseIdempotency (audit #2 A2)", () => {
  it("proceeds when the idempotency key is new", () => {
    assert.deepEqual(
      resolveVoucherPurchaseIdempotency({
        existing: null,
        requesterEmail: "buyer@example.ca",
      }),
      { kind: "proceed" }
    );
  });

  it("rejects replay by a different purchaser email", () => {
    assert.deepEqual(
      resolveVoucherPurchaseIdempotency({
        existing: { status: "active", purchaser_email: "buyer@example.ca" },
        requesterEmail: "attacker@example.ca",
      }),
      { kind: "reject-foreign" }
    );
  });

  it("replays an issued voucher only for the purchaser", () => {
    assert.deepEqual(
      resolveVoucherPurchaseIdempotency({
        existing: { status: "active", purchaser_email: "Buyer@Example.ca" },
        requesterEmail: "buyer@example.ca",
      }),
      { kind: "replay-issued" }
    );
  });

  it("resumes a pending purchase for the purchaser", () => {
    assert.deepEqual(
      resolveVoucherPurchaseIdempotency({
        existing: { status: "pending", purchaser_email: "buyer@example.ca" },
        requesterEmail: "buyer@example.ca",
      }),
      { kind: "resume-pending" }
    );
  });

  it("rejects replay of a voided voucher", () => {
    assert.deepEqual(
      resolveVoucherPurchaseIdempotency({
        existing: { status: "void", purchaser_email: "buyer@example.ca" },
        requesterEmail: "buyer@example.ca",
      }),
      { kind: "reject-void" }
    );
  });
});

describe("resolveVoucherDisputeAction (audit #2 A3)", () => {
  it("voids an unspent voucher without flagging", () => {
    assert.deepEqual(
      resolveVoucherDisputeAction({
        status: "active",
        initialAmountCents: 25000,
        remainingAmountCents: 25000,
      }),
      { kind: "void", redeemedCents: 0 }
    );
  });

  it("voids and flags a partially redeemed voucher", () => {
    assert.deepEqual(
      resolveVoucherDisputeAction({
        status: "active",
        initialAmountCents: 25000,
        remainingAmountCents: 10000,
      }),
      { kind: "void-and-flag", redeemedCents: 15000 }
    );
  });

  it("voids and flags a fully redeemed voucher", () => {
    assert.deepEqual(
      resolveVoucherDisputeAction({
        status: "redeemed",
        initialAmountCents: 25000,
        remainingAmountCents: 0,
      }),
      { kind: "void-and-flag", redeemedCents: 25000 }
    );
  });

  it("leaves an already-void voucher alone", () => {
    assert.deepEqual(
      resolveVoucherDisputeAction({
        status: "void",
        initialAmountCents: 25000,
        remainingAmountCents: 0,
      }),
      { kind: "already-void", redeemedCents: 25000 }
    );
  });
});

describe("planGroupDashboardRefund (audit #2 F1 group webhook)", () => {
  const groupRows = [
    { id: "pay-1", booking_id: "booking-1", amount_cents: 30000, refunded_cents: 0 },
    { id: "pay-2", booking_id: "booking-2", amount_cents: 10000, refunded_cents: 0 },
  ];

  it("allocates a full group refund across every suite", () => {
    assert.deepEqual(
      planGroupDashboardRefund({ ledgerRows: groupRows, refundCents: 40000 }),
      [
        { bookingPaymentId: "pay-1", bookingId: "booking-1", amountCents: 30000 },
        { bookingPaymentId: "pay-2", bookingId: "booking-2", amountCents: 10000 },
      ]
    );
  });

  it("allocates a partial refund proportionally, penny-exact", () => {
    const legs = planGroupDashboardRefund({
      ledgerRows: groupRows,
      refundCents: 10001,
    });
    assert.equal(
      legs.reduce((sum, l) => sum + l.amountCents, 0),
      10001
    );
    assert.deepEqual(
      legs.map((l) => l.amountCents),
      [7501, 2500]
    );
  });

  it("respects already-refunded balances per row", () => {
    const legs = planGroupDashboardRefund({
      ledgerRows: [
        { id: "pay-1", booking_id: "booking-1", amount_cents: 30000, refunded_cents: 30000 },
        { id: "pay-2", booking_id: "booking-2", amount_cents: 10000, refunded_cents: 0 },
      ],
      refundCents: 5000,
    });
    assert.deepEqual(legs, [
      { bookingPaymentId: "pay-2", bookingId: "booking-2", amountCents: 5000 },
    ]);
  });

  it("single-booking refund is one leg for the full amount", () => {
    assert.deepEqual(
      planGroupDashboardRefund({
        ledgerRows: [
          { id: "pay-1", booking_id: "booking-1", amount_cents: 30000, refunded_cents: 0 },
        ],
        refundCents: 12345,
      }),
      [{ bookingPaymentId: "pay-1", bookingId: "booking-1", amountCents: 12345 }]
    );
  });
});

describe("resolveGroupChargeIdempotency (audit #2 B1)", () => {
  const bookings = [
    { user_id: "user-1", guest_email: "Guest@Example.ca" },
    { user_id: "user-1", guest_email: "Guest@Example.ca" },
  ];
  const rows = (statuses: string[]) =>
    statuses.map((status, i) => ({ booking_id: `booking-${i}`, status }));

  it("proceeds when the idempotency key is new", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: [],
        existingBookings: [],
        requesterUserId: null,
        requesterEmail: "guest@example.ca",
      }),
      { kind: "proceed", staleRowBookingIds: [] }
    );
  });

  it("replays a completed group for the guest email owner", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: rows(["completed", "completed"]),
        existingBookings: bookings,
        requesterUserId: null,
        requesterEmail: "guest@example.ca",
      }),
      { kind: "replay-completed" }
    );
  });

  it("replays a completed group for the signed-in owner", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: rows(["completed", "partially_refunded"]),
        existingBookings: bookings,
        requesterUserId: "user-1",
        requesterEmail: "someone-else@example.ca",
      }),
      { kind: "replay-completed" }
    );
  });

  it("rejects a foreign replay without leaking the group", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: rows(["completed", "completed"]),
        existingBookings: bookings,
        requesterUserId: "user-2",
        requesterEmail: "attacker@example.ca",
      }),
      { kind: "reject-foreign" }
    );
  });

  it("rejects while any leg is still pending (in-flight attempt)", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: rows(["completed", "pending"]),
        existingBookings: bookings,
        requesterUserId: null,
        requesterEmail: "guest@example.ca",
      }),
      { kind: "reject-pending" }
    );
  });

  it("proceeds after a compensated failure, naming stale rows to clear", () => {
    assert.deepEqual(
      resolveGroupChargeIdempotency({
        existingRows: rows(["refunded", "failed"]),
        existingBookings: bookings,
        requesterUserId: null,
        requesterEmail: "guest@example.ca",
      }),
      { kind: "proceed", staleRowBookingIds: ["booking-0", "booking-1"] }
    );
  });
});

describe("planGroupChargeCompensation (audit #2 B1/B2)", () => {
  it("marks failed when nothing was captured", () => {
    assert.equal(
      planGroupChargeCompensation({ capturedSquarePaymentId: null }),
      "mark-failed"
    );
  });

  it("refunds first when Square captured before the failure", () => {
    assert.equal(
      planGroupChargeCompensation({ capturedSquarePaymentId: "sq-1" }),
      "refund-then-mark-failed"
    );
  });

  it("marks failed once the compensating refund lands", () => {
    assert.equal(
      planGroupChargeCompensation({
        capturedSquarePaymentId: "sq-1",
        compensatingRefundSucceeded: true,
      }),
      "mark-failed"
    );
  });

  it("parks in needs-recovery when the compensating refund fails", () => {
    assert.equal(
      planGroupChargeCompensation({
        capturedSquarePaymentId: "sq-1",
        compensatingRefundSucceeded: false,
      }),
      "needs-recovery"
    );
  });
});

describe("resolveVoucherLedgerFailure (audit #2 B2)", () => {
  it("restores the voucher and fails the request, never false success", () => {
    assert.deepEqual(
      resolveVoucherLedgerFailure({ redeemedVoucherCents: 5000 }),
      { restoreVoucher: true, statusCode: 500 }
    );
  });

  it("still fails the request when nothing was redeemed", () => {
    assert.deepEqual(resolveVoucherLedgerFailure({ redeemedVoucherCents: 0 }), {
      restoreVoucher: false,
      statusCode: 500,
    });
  });
});

describe("shouldRotateIdempotencyKey (audit #2 B6)", () => {
  it("rotates on success and on cart/amount change", () => {
    assert.equal(shouldRotateIdempotencyKey({ succeeded: true }), true);
    assert.equal(shouldRotateIdempotencyKey({ cartChanged: true }), true);
  });

  it("rotates on definitive pre-capture decline/validation", () => {
    assert.equal(shouldRotateIdempotencyKey({ status: 402 }), true);
    assert.equal(shouldRotateIdempotencyKey({ status: 400 }), true);
  });

  it("rotates when the server flags the key as burned", () => {
    assert.equal(
      shouldRotateIdempotencyKey({ status: 409, canRotateKey: true }),
      true
    );
  });

  it("retains across ambiguous failures so retry hits idempotency", () => {
    assert.equal(shouldRotateIdempotencyKey({ status: null }), false);
    assert.equal(shouldRotateIdempotencyKey({ status: 500 }), false);
    assert.equal(shouldRotateIdempotencyKey({ status: 409 }), false);
    assert.equal(shouldRotateIdempotencyKey({ status: 429 }), false);
    assert.equal(shouldRotateIdempotencyKey({}), false);
  });
});

describe("promo claim/release decisions (audit #2 B3)", () => {
  it("B3 gates on the atomic RPC boolean", () => {
    assert.deepEqual(
      resolvePromoClaimOutcome({
        rpcData: true,
        rpcError: null,
        isLocalDevMode: false,
      }),
      { kind: "claimed" }
    );
    assert.deepEqual(
      resolvePromoClaimOutcome({
        rpcData: false,
        rpcError: null,
        isLocalDevMode: false,
      }),
      { kind: "cap-reached" }
    );
  });

  it("B3 RPC error fails closed in production, falls back only locally", () => {
    const err = { message: "function does not exist" };
    assert.deepEqual(
      resolvePromoClaimOutcome({
        rpcData: null,
        rpcError: err,
        isLocalDevMode: false,
      }),
      { kind: "error" }
    );
    assert.deepEqual(
      resolvePromoClaimOutcome({
        rpcData: null,
        rpcError: err,
        isLocalDevMode: true,
      }),
      { kind: "local-fallback" }
    );
  });

  it("B3 releases on failure, keeps on success and needs_recovery", () => {
    assert.equal(
      resolvePromoClaimRelease({ claimed: true, outcome: "failed" }),
      "release"
    );
    assert.equal(
      resolvePromoClaimRelease({ claimed: true, outcome: "succeeded" }),
      "keep-claimed"
    );
    assert.equal(
      resolvePromoClaimRelease({ claimed: true, outcome: "needs-recovery" }),
      "keep-claimed"
    );
    assert.equal(
      resolvePromoClaimRelease({ claimed: false, outcome: "failed" }),
      "nothing-claimed"
    );
  });
});

describe("resolveWebhookClaim (audit #2 F6 stale-received sweep)", () => {
  const nowMs = Date.UTC(2026, 11, 11, 12, 0, 0);

  it("reclaims a received row older than the reclaim window", () => {
    assert.equal(
      resolveWebhookClaim({
        existingStatus: "received",
        receivedAtMs: nowMs - WEBHOOK_RECEIVED_RECLAIM_MS,
        nowMs,
      }),
      "reclaim-stale-received"
    );
    assert.equal(
      resolveWebhookClaim({
        existingStatus: "received",
        receivedAtMs: nowMs - WEBHOOK_RECEIVED_RECLAIM_MS - 60_000,
        nowMs,
      }),
      "reclaim-stale-received"
    );
  });

  it("treats a fresh received row as a duplicate (concurrent delivery)", () => {
    assert.equal(
      resolveWebhookClaim({
        existingStatus: "received",
        receivedAtMs: nowMs - 1_000,
        nowMs,
      }),
      "duplicate"
    );
  });

  it("never reclaims processed rows or rows without a timestamp", () => {
    assert.equal(
      resolveWebhookClaim({
        existingStatus: "processed",
        receivedAtMs: nowMs - 86_400_000,
        nowMs,
      }),
      "duplicate"
    );
    assert.equal(
      resolveWebhookClaim({
        existingStatus: "received",
        receivedAtMs: null,
        nowMs,
      }),
      "duplicate"
    );
    assert.equal(
      resolveWebhookClaim({
        existingStatus: undefined,
        receivedAtMs: nowMs - 86_400_000,
        nowMs,
      }),
      "duplicate"
    );
  });
});

describe("resolveGroupWebhookReconciliation (post-audit #2)", () => {
  it("completes pending sibling rows when Square reports COMPLETED", () => {
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "COMPLETED",
        siblingStatuses: ["pending", "pending"],
      }),
      "complete-pending"
    );
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "COMPLETED",
        siblingStatuses: ["completed", "pending"],
      }),
      "complete-pending"
    );
  });

  it("syncs metadata only when all siblings are already completed or refunded", () => {
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "COMPLETED",
        siblingStatuses: ["completed", "completed"],
      }),
      "sync-metadata-only"
    );
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "FAILED",
        siblingStatuses: ["completed", "refunded"],
      }),
      "sync-metadata-only"
    );
  });

  it("fails pending sibling rows on FAILED/CANCELED only when all are pending", () => {
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "FAILED",
        siblingStatuses: ["pending", "pending"],
      }),
      "fail-pending"
    );
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "CANCELED",
        siblingStatuses: ["pending", "pending"],
      }),
      "fail-pending"
    );
    assert.equal(
      resolveGroupWebhookReconciliation({
        squareStatus: "FAILED",
        siblingStatuses: ["completed", "pending"],
      }),
      "sync-metadata-only"
    );
  });
});

describe("resolveCapturedMoneyForRollback (post-audit #2)", () => {
  it("uses Square's actual captured amount and currency on mismatch", () => {
    assert.deepEqual(
      resolveCapturedMoneyForRollback({
        amountMoney: { amount: BigInt(15000), currency: "usd" },
        fallbackAmountCents: 40000,
        fallbackCurrency: "CAD",
      }),
      { amountCents: 15000, currency: "USD" }
    );
  });

  it("falls back to expected amount/currency when amountMoney is missing or non-positive", () => {
    assert.deepEqual(
      resolveCapturedMoneyForRollback({
        amountMoney: undefined,
        fallbackAmountCents: 40000,
        fallbackCurrency: "cad",
      }),
      { amountCents: 40000, currency: "CAD" }
    );
    assert.deepEqual(
      resolveCapturedMoneyForRollback({
        amountMoney: { amount: BigInt(0), currency: "" },
        fallbackAmountCents: 25000,
        fallbackCurrency: "CAD",
      }),
      { amountCents: 25000, currency: "CAD" }
    );
  });
});
