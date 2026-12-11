import { normalizeGuestEmail } from "./guestBookingUtils.ts";

/**
 * Pure decision logic for the money paths (charge idempotency, Square
 * webhook ledger transitions, refund allocation, cancel recovery).
 * Extracted from the route/service layer so the exact decisions behind
 * audit findings A4, B1, B2, and B5 are unit-testable without Supabase,
 * Square, or the Next.js runtime. Callers own all I/O; these functions
 * only decide.
 */

// ---------------------------------------------------------------------------
// Charge-route idempotency (audit A4 + B5)
// ---------------------------------------------------------------------------

export interface ExistingChargePayment {
  booking_id: string | number;
  status: string;
  receipt_url?: string | null;
}

export interface ExistingChargeBooking {
  user_id?: string | number | null;
  guest_email?: string | null;
  confirmation_code?: string | null;
}

export type ChargeIdempotencyDecision =
  | { kind: "proceed" }
  | { kind: "reject-foreign" }
  | { kind: "reject-pending" }
  | {
      kind: "replay-completed";
      bookingId: string;
      confirmationCode: string | null;
      emailForToken: string;
      receiptUrl: string | null;
    };

/**
 * Decides what a charge request with a previously-seen idempotency key
 * should do. A replay is only honoured for the booking's owner (signed-in
 * user id or matching guest email) — never hand another session's booking
 * id, confirmation code, or guest token to the requester.
 */
export function resolveChargeIdempotency(params: {
  existingPayment: ExistingChargePayment | null | undefined;
  existingBooking: ExistingChargeBooking | null | undefined;
  requesterUserId: string | null | undefined;
  requesterEmail: string;
}): ChargeIdempotencyDecision {
  const { existingPayment, existingBooking } = params;
  if (!existingPayment) {
    return { kind: "proceed" };
  }

  const ownerMatchesUser = Boolean(
    params.requesterUserId &&
      existingBooking?.user_id &&
      String(existingBooking.user_id) === params.requesterUserId
  );
  const ownerMatchesEmail = Boolean(
    existingBooking?.guest_email &&
      normalizeGuestEmail(String(existingBooking.guest_email)) ===
        params.requesterEmail
  );

  if (!existingBooking || (!ownerMatchesUser && !ownerMatchesEmail)) {
    return { kind: "reject-foreign" };
  }

  if (existingPayment.status === "completed") {
    return {
      kind: "replay-completed",
      bookingId: String(existingPayment.booking_id),
      confirmationCode: existingBooking.confirmation_code || null,
      emailForToken: existingBooking.guest_email || params.requesterEmail,
      receiptUrl: existingPayment.receipt_url ?? null,
    };
  }

  if (existingPayment.status === "pending") {
    return { kind: "reject-pending" };
  }

  // Failed/canceled prior attempts fall through to a fresh charge.
  return { kind: "proceed" };
}

// ---------------------------------------------------------------------------
// Square webhook ledger transitions (audit B1 monotonic guard)
// ---------------------------------------------------------------------------

/**
 * Next booking_payments.status for a Square payment.updated event, or
 * undefined for "leave the ledger row's status unchanged". Never
 * downgrades a completed/refunded payment.
 */
export function resolveLedgerPaymentStatus(params: {
  squareStatus: string;
  currentStatus: string;
  refundedCents: number;
  amountCents: number;
}): string | undefined {
  const { squareStatus, currentStatus, refundedCents, amountCents } = params;

  if (squareStatus === "COMPLETED") {
    if (currentStatus === "refunded") {
      return undefined;
    }
    if (refundedCents > 0) {
      return refundedCents >= amountCents ? "refunded" : "partially_refunded";
    }
    return "completed";
  }

  if (squareStatus === "FAILED" || squareStatus === "CANCELED") {
    if (currentStatus === "pending") {
      return squareStatus === "CANCELED" ? "canceled" : "failed";
    }
    return undefined;
  }

  return undefined;
}

/** Maps a Square refund status onto the booking_refunds.status vocabulary. */
export function mapSquareRefundStatus(
  squareStatus: string | null | undefined
): "completed" | "failed" | "rejected" | "pending" {
  return squareStatus === "COMPLETED"
    ? "completed"
    : squareStatus === "FAILED"
      ? "failed"
      : squareStatus === "REJECTED"
        ? "rejected"
        : "pending";
}

/**
 * booking_payments.status after refunds totalling `refundedCents` against
 * a payment of `amountCents` (null when the parent payment is unknown).
 */
export function resolveRefundPaymentStatus(
  refundedCents: number,
  amountCents: number | null | undefined
): "refunded" | "partially_refunded" {
  return amountCents != null && refundedCents >= amountCents
    ? "refunded"
    : "partially_refunded";
}

// ---------------------------------------------------------------------------
// Refund allocation + cancel recovery (audit B2)
// ---------------------------------------------------------------------------

/**
 * How much of one payment can still be refunded, counting both refunds
 * Square already reports and in-flight pending refund rows, so concurrent
 * refund calls cannot over-refund.
 */
export function computePaymentRefundable(params: {
  amountCents: number;
  refundedCents: number;
  reservedCents: number;
}): { alreadyReservedCents: number; refundableCents: number } {
  const alreadyReservedCents = Math.max(
    params.refundedCents,
    params.reservedCents
  );
  return {
    alreadyReservedCents,
    refundableCents: Math.max(0, params.amountCents - alreadyReservedCents),
  };
}

/**
 * What to do with a booking locked in `cancelling` when the cancel flow
 * throws: roll back to confirmed only if nothing was refunded; a partial
 * refund stays in `cancelling` for admin recovery instead of silently
 * re-confirming a half-refunded stay.
 */
export function resolveCancelFailureRecovery(
  refundedCents: number
): "rollback-to-confirmed" | "needs-admin-recovery" {
  return refundedCents === 0
    ? "rollback-to-confirmed"
    : "needs-admin-recovery";
}

// ---------------------------------------------------------------------------
// Group payment allocation (moved from groupBookingUtils so webhook refund
// planning and its tests share one allocator; groupBookingUtils re-exports)
// ---------------------------------------------------------------------------

export interface GroupAllocationInput {
  id: string;
  dueCents: number;
}

export interface GroupAllocationResult {
  id: string;
  allocatedCents: number;
}

/**
 * Allocates `totalPaidCents` proportionally across suites using the
 * largest-remainder (Hamilton) method so SUM(allocatedCents) === totalPaidCents
 * with zero penny drift.
 */
export function allocateGroupPaymentCents(
  items: GroupAllocationInput[],
  totalPaidCents: number
): GroupAllocationResult[] {
  if (items.length === 0) return [];
  const safeTotalPaid = Math.max(0, Math.round(totalPaidCents));
  const totalDue = items.reduce(
    (sum, item) => sum + Math.max(0, Math.round(item.dueCents)),
    0
  );

  if (safeTotalPaid === 0 || totalDue === 0) {
    return items.map((item) => ({ id: item.id, allocatedCents: 0 }));
  }

  // Exact match fast-path
  if (safeTotalPaid === totalDue) {
    return items.map((item) => ({
      id: item.id,
      allocatedCents: Math.max(0, Math.round(item.dueCents)),
    }));
  }

  const shares = items.map((item, index) => {
    const due = Math.max(0, Math.round(item.dueCents));
    const exact = (safeTotalPaid * due) / totalDue;
    const floored = Math.floor(exact);
    return {
      id: item.id,
      index,
      floored,
      remainder: exact - floored,
    };
  });

  const sumFloored = shares.reduce((sum, s) => sum + s.floored, 0);
  let remainingPennies = safeTotalPaid - sumFloored;

  // Distribute leftover pennies to suites with the largest fractional remainders
  const sortedByRemainder = [...shares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return a.index - b.index;
  });

  for (let i = 0; i < sortedByRemainder.length && remainingPennies > 0; i += 1) {
    sortedByRemainder[i].floored += 1;
    remainingPennies -= 1;
  }

  return shares.map((s) => ({
    id: s.id,
    allocatedCents: s.floored,
  }));
}
// ---------------------------------------------------------------------------
// Audit #2 F1 — voucher purchase verification (A2) + dispute policy (A3)
// ---------------------------------------------------------------------------

export type SquareAmountVerification =
  | { ok: true }
  | { ok: false; reason: "missing" | "amount-mismatch" | "currency-mismatch" };

/**
 * Asserts a Square payment actually captured the expected amount/currency
 * before anything is minted or confirmed against it (audit #2 A2: voucher
 * purchase previously trusted the request's claimed amount, so an
 * idempotent replay of a small payment could mint a large voucher).
 * Square SDK amounts are bigint; webhook JSON amounts are number.
 */
export function verifySquarePaymentAmount(params: {
  amountMoney:
    | { amount?: bigint | number | string | null; currency?: string | null }
    | null
    | undefined;
  expectedAmountCents: number;
  expectedCurrency: string;
}): SquareAmountVerification {
  const { amountMoney } = params;
  if (!amountMoney || amountMoney.amount == null) {
    return { ok: false, reason: "missing" };
  }
  let actualCents: bigint;
  try {
    actualCents = BigInt(amountMoney.amount);
  } catch {
    return { ok: false, reason: "missing" };
  }
  if (actualCents !== BigInt(params.expectedAmountCents)) {
    return { ok: false, reason: "amount-mismatch" };
  }
  if (
    (amountMoney.currency || "").toUpperCase() !==
    params.expectedCurrency.toUpperCase()
  ) {
    return { ok: false, reason: "currency-mismatch" };
  }
  return { ok: true };
}

export interface ExistingVoucherPurchase {
  status: string;
  purchaser_email?: string | null;
}

export type VoucherPurchaseIdempotencyDecision =
  | { kind: "proceed" }
  | { kind: "reject-foreign" }
  | { kind: "reject-void" }
  | { kind: "replay-issued" }
  | { kind: "resume-pending" };

/**
 * Decides what a voucher purchase with a previously-seen idempotency key
 * should do (audit #2 A2). Replay is scoped to the purchaser email —
 * never hand a voucher code to a different requester. A pending row
 * (inserted before Square capture) resumes: Square's own idempotency
 * makes the re-charge safe, then the row activates.
 */
export function resolveVoucherPurchaseIdempotency(params: {
  existing: ExistingVoucherPurchase | null | undefined;
  requesterEmail: string;
}): VoucherPurchaseIdempotencyDecision {
  const { existing } = params;
  if (!existing) {
    return { kind: "proceed" };
  }
  const ownerMatches = Boolean(
    existing.purchaser_email &&
      normalizeGuestEmail(String(existing.purchaser_email)) ===
        normalizeGuestEmail(params.requesterEmail)
  );
  if (!ownerMatches) {
    return { kind: "reject-foreign" };
  }
  if (existing.status === "pending") {
    return { kind: "resume-pending" };
  }
  if (existing.status === "void") {
    return { kind: "reject-void" };
  }
  // active / redeemed: already issued to this purchaser.
  return { kind: "replay-issued" };
}

export type VoucherDisputeAction =
  | { kind: "already-void"; redeemedCents: number }
  | { kind: "void"; redeemedCents: 0 }
  | { kind: "void-and-flag"; redeemedCents: number };

/**
 * Policy for a refunded/disputed voucher purchase (audit #2 A3): void the
 * voucher so unspent balance cannot be redeemed; if any of it was already
 * spent, flag for admin follow-up instead of silently editing ledgers.
 */
export function resolveVoucherDisputeAction(params: {
  status: string;
  initialAmountCents: number;
  remainingAmountCents: number;
}): VoucherDisputeAction {
  const redeemedCents = Math.max(
    0,
    params.initialAmountCents - params.remainingAmountCents
  );
  if (params.status === "void") {
    return { kind: "already-void", redeemedCents };
  }
  if (redeemedCents > 0) {
    return { kind: "void-and-flag", redeemedCents };
  }
  return { kind: "void", redeemedCents: 0 };
}

export interface GroupLedgerRow {
  id: string;
  booking_id: string;
  amount_cents: number;
  refunded_cents?: number | null;
}

export interface GroupRefundLeg {
  bookingPaymentId: string;
  bookingId: string;
  amountCents: number;
}

/**
 * Plans a Square Dashboard refund against a (possibly group) payment:
 * allocates the refunded cents across every booking_payments row sharing
 * the Square payment, proportional to each row's un-refunded balance,
 * penny-exact. Fixes the .maybeSingle() bug that silently dropped
 * dashboard refunds/chargebacks on multi-suite stays (audit #2 F1).
 */
export function planGroupDashboardRefund(params: {
  ledgerRows: GroupLedgerRow[];
  refundCents: number;
}): GroupRefundLeg[] {
  const allocations = allocateGroupPaymentCents(
    params.ledgerRows.map((row) => ({
      id: row.id,
      dueCents: Math.max(
        0,
        Number(row.amount_cents || 0) - Number(row.refunded_cents || 0)
      ),
    })),
    params.refundCents
  );
  const byId = new Map(params.ledgerRows.map((row) => [row.id, row]));
  return allocations
    .filter((a) => a.allocatedCents > 0)
    .map((a) => ({
      bookingPaymentId: a.id,
      bookingId: String(byId.get(a.id)?.booking_id ?? ""),
      amountCents: a.allocatedCents,
    }));
}

// ---------------------------------------------------------------------------
// Audit #2 F2 — group charge idempotency (B1), failure compensation (B1/B2),
// client key rotation (B6)
// ---------------------------------------------------------------------------

export interface ExistingGroupPaymentRow {
  booking_id: string | number;
  status: string;
}

export interface ExistingGroupBooking {
  user_id?: string | number | null;
  guest_email?: string | null;
}

export type GroupChargeIdempotencyDecision =
  | { kind: "proceed"; staleRowBookingIds: string[] }
  | { kind: "reject-foreign" }
  | { kind: "reject-pending" }
  | { kind: "replay-completed" };

const GROUP_TERMINAL_FAILURE_STATUSES = new Set([
  "failed",
  "canceled",
  "refunded",
]);

/**
 * Decides what a group charge with a previously-seen idempotency key
 * should do (audit #2 B1: group charge had no pre-check at all, so a
 * retry created fresh holds and re-charged). Replay is scoped to the
 * group owner (signed-in user id or guest email), mirroring
 * resolveChargeIdempotency. Rows left failed/canceled/refunded by a
 * compensated attempt fall through to a fresh charge; the caller deletes
 * those stale rows first so the per-leg unique keys can be reused.
 */
export function resolveGroupChargeIdempotency(params: {
  existingRows: ExistingGroupPaymentRow[];
  existingBookings: ExistingGroupBooking[];
  requesterUserId: string | null | undefined;
  requesterEmail: string;
}): GroupChargeIdempotencyDecision {
  const { existingRows, existingBookings } = params;
  if (existingRows.length === 0) {
    return { kind: "proceed", staleRowBookingIds: [] };
  }

  const ownerMatches = existingBookings.some((booking) => {
    const userMatch = Boolean(
      params.requesterUserId &&
        booking.user_id &&
        String(booking.user_id) === params.requesterUserId
    );
    const emailMatch = Boolean(
      booking.guest_email &&
        normalizeGuestEmail(String(booking.guest_email)) ===
          normalizeGuestEmail(params.requesterEmail)
    );
    return userMatch || emailMatch;
  });

  if (existingBookings.length === 0 || !ownerMatches) {
    return { kind: "reject-foreign" };
  }

  if (existingRows.some((row) => row.status === "pending")) {
    return { kind: "reject-pending" };
  }

  if (
    existingRows.every((row) =>
      GROUP_TERMINAL_FAILURE_STATUSES.has(row.status)
    )
  ) {
    return {
      kind: "proceed",
      staleRowBookingIds: existingRows.map((row) => String(row.booking_id)),
    };
  }

  // Completed / partially_refunded mix with nothing pending: the group
  // was charged; replay it instead of charging again.
  return { kind: "replay-completed" };
}

export type GroupChargeCompensation =
  | "mark-failed"
  | "refund-then-mark-failed"
  | "needs-recovery";

/**
 * Post-failure compensation for group charge (audit #2 B1: the catch
 * block marked bookings failed even after Square captured, keeping the
 * guest's money with no stay and no refund). Before capture, failing the
 * holds is enough. After capture, refund first and only mark failed once
 * the refund lands; if the refund itself fails, park the group in
 * needs_recovery for admin follow-up instead of abandoning the payment.
 */
export function planGroupChargeCompensation(params: {
  capturedSquarePaymentId: string | null | undefined;
  compensatingRefundSucceeded?: boolean | null;
}): GroupChargeCompensation {
  if (!params.capturedSquarePaymentId) {
    return "mark-failed";
  }
  if (params.compensatingRefundSucceeded == null) {
    return "refund-then-mark-failed";
  }
  return params.compensatingRefundSucceeded
    ? "mark-failed"
    : "needs-recovery";
}

/**
 * Single-charge voucher-leg ledger failure (audit #2 B2): the voucher was
 * already redeemed but its ledger row could not be written. Never report
 * success — restore the voucher and fail the request so the guest can
 * retry with the same idempotency key.
 */
export function resolveVoucherLedgerFailure(params: {
  redeemedVoucherCents: number;
}): { restoreVoucher: boolean; statusCode: 500 } {
  return {
    restoreVoucher: params.redeemedVoucherCents > 0,
    statusCode: 500,
  };
}

/**
 * Client idempotency-key rotation (audit #2 B6: clients rotated the key
 * after any failure, including post-capture ambiguity, so a retry
 * double-charged instead of hitting server-side idempotency). Retain the
 * key across ambiguous failures (network, timeout, 5xx, 409-pending,
 * 429); rotate only on success, cart/amount change, a definitive
 * pre-capture decline/validation error (400/402), or when the server
 * explicitly flags the key as burned (canRotateKey, e.g. foreign replay).
 */
export function shouldRotateIdempotencyKey(params: {
  succeeded?: boolean;
  cartChanged?: boolean;
  status?: number | null;
  errorCode?: string | null;
  canRotateKey?: boolean | null;
}): boolean {
  if (params.succeeded || params.cartChanged || params.canRotateKey) {
    return true;
  }
  return params.status === 400 || params.status === 402;
}

// ---------------------------------------------------------------------------
// Promo slot claim/release (audit #2 B3 + Dec 7 B4 residual)
// ---------------------------------------------------------------------------

export type PromoClaimOutcome =
  | { kind: "claimed" }
  | { kind: "cap-reached" }
  | { kind: "local-fallback" }
  | { kind: "error" };

/**
 * Decides what a promo-slot claim attempt means. The atomic
 * increment_promo_code_usage RPC returns true when a slot was claimed and
 * false when the cap is exhausted. An RPC error in production fails closed
 * ("error" — caller aborts before capture, no discount given away, no slot
 * burned); only Local Dev Mode may fall back to read-modify-write.
 */
export function resolvePromoClaimOutcome(params: {
  rpcData: unknown;
  rpcError: unknown;
  isLocalDevMode: boolean;
}): PromoClaimOutcome {
  if (!params.rpcError) {
    return params.rpcData === true
      ? { kind: "claimed" }
      : { kind: "cap-reached" };
  }
  return params.isLocalDevMode ? { kind: "local-fallback" } : { kind: "error" };
}

export type PromoClaimReleaseDecision =
  | "release"
  | "keep-claimed"
  | "nothing-claimed";

/**
 * Decides whether a claimed promo slot goes back after a charge attempt.
 * Success keeps the claim (the discounted stay stands). Failure before
 * capture or after a compensating refund releases it. A captured payment
 * parked in needs_recovery keeps the claim — the stay may still be
 * recovered, and releasing would let the slot be spent twice.
 */
export function resolvePromoClaimRelease(params: {
  claimed: boolean;
  outcome: "succeeded" | "failed" | "needs-recovery";
}): PromoClaimReleaseDecision {
  if (!params.claimed) return "nothing-claimed";
  return params.outcome === "failed" ? "release" : "keep-claimed";
}

/**
 * Audit #2 F6 (Dec 7 B1 residual): a square_webhook_events row stuck in
 * "received" means a previous delivery claimed the event then died before
 * marking it processed (crash/timeout between claim and completion, where
 * the catch-rollback never ran). Square retries the delivery; treating the
 * stale row as a permanent duplicate would silently drop the event. Rows
 * older than the reclaim window may be reclaimed and reprocessed — every
 * handler branch is idempotent (monotonic ledger guards, void-if-needed).
 */
export const WEBHOOK_RECEIVED_RECLAIM_MS = 5 * 60 * 1000;

export type WebhookClaimDecision = "duplicate" | "reclaim-stale-received";

export function resolveWebhookClaim(params: {
  existingStatus: string | null | undefined;
  receivedAtMs: number | null | undefined;
  nowMs: number;
  reclaimAfterMs?: number;
}): WebhookClaimDecision {
  if (params.existingStatus !== "received") return "duplicate";
  const receivedAtMs = params.receivedAtMs;
  if (receivedAtMs === null || receivedAtMs === undefined || Number.isNaN(receivedAtMs)) {
    return "duplicate";
  }
  const reclaimAfterMs = params.reclaimAfterMs ?? WEBHOOK_RECEIVED_RECLAIM_MS;
  return params.nowMs - receivedAtMs >= reclaimAfterMs
    ? "reclaim-stale-received"
    : "duplicate";
}

// ---------------------------------------------------------------------------
// Group webhook reconciliation + actual captured money rollback
// ---------------------------------------------------------------------------

export type GroupWebhookReconciliationDecision =
  | "complete-pending"
  | "fail-pending"
  | "sync-metadata-only";

/**
 * Decides how a Square payment.updated/payment.created webhook should
 * reconcile a multi-suite group payment. If the server crashed after
 * Square capture (leaving sibling ledger rows in "pending"), a COMPLETED
 * webhook transitions those pending rows to completed and confirms the
 * group. Already-completed/refunded rows are never downgraded.
 */
export function resolveGroupWebhookReconciliation(params: {
  squareStatus: string;
  siblingStatuses: string[];
}): GroupWebhookReconciliationDecision {
  const { squareStatus, siblingStatuses } = params;
  const hasPending = siblingStatuses.some((s) => s === "pending");
  if (!hasPending) return "sync-metadata-only";

  if (squareStatus === "COMPLETED") {
    return "complete-pending";
  }
  if (
    (squareStatus === "FAILED" || squareStatus === "CANCELED") &&
    siblingStatuses.every((s) => s === "pending")
  ) {
    return "fail-pending";
  }
  return "sync-metadata-only";
}

/**
 * Resolves the exact amount and currency to pass to a compensating Square
 * refund after capture. Always prefers Square's reported amountMoney over
 * the request's expected total so an amount-mismatch failure refunds the
 * actual captured cents instead of getting rejected by Square.
 */
export function resolveCapturedMoneyForRollback(params: {
  amountMoney:
    | { amount?: bigint | number | null; currency?: string | null }
    | null
    | undefined;
  fallbackAmountCents: number;
  fallbackCurrency: string;
}): { amountCents: number; currency: string } {
  const rawAmount = params.amountMoney?.amount;
  const parsedAmount =
    typeof rawAmount === "bigint"
      ? Number(rawAmount)
      : typeof rawAmount === "number"
        ? rawAmount
        : NaN;
  const amountCents =
    Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Math.round(parsedAmount)
      : params.fallbackAmountCents;

  const rawCurrency = params.amountMoney?.currency?.trim().toUpperCase();
  const currency = rawCurrency || params.fallbackCurrency.trim().toUpperCase();

  return { amountCents, currency };
}
