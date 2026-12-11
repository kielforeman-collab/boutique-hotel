import crypto from "node:crypto";
import type { GiftVoucherRecord } from "../types/vouchers.ts";

const VOUCHER_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Audit #2 B4: new codes carry a 10-char suffix (~50 bits) instead of 6
 * (~30 bits) so the public validate endpoint is not a practical
 * enumeration oracle. Legacy 6-char codes keep validating.
 */
export const VOUCHER_CODE_SUFFIX_LENGTH = 10;
const LEGACY_VOUCHER_CODE_SUFFIX_LENGTH = 6;

export function generateGiftVoucherCode(): string {
  const bytes = crypto.randomBytes(VOUCHER_CODE_SUFFIX_LENGTH);
  let suffix = "";
  for (let i = 0; i < VOUCHER_CODE_SUFFIX_LENGTH; i += 1) {
    suffix += VOUCHER_ALPHABET[bytes[i] % VOUCHER_ALPHABET.length];
  }
  return `GIFT-PS-${suffix}`;
}

export function normalizeGiftVoucherCode(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (cleaned.startsWith("GIFT-PS-")) return cleaned;
  if (
    cleaned.startsWith("PS-") &&
    (cleaned.length === 3 + LEGACY_VOUCHER_CODE_SUFFIX_LENGTH ||
      cleaned.length === 3 + VOUCHER_CODE_SUFFIX_LENGTH)
  ) {
    return `GIFT-${cleaned}`;
  }
  if (
    new RegExp(
      `^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{${LEGACY_VOUCHER_CODE_SUFFIX_LENGTH}}$`
    ).test(cleaned) ||
    new RegExp(
      `^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{${VOUCHER_CODE_SUFFIX_LENGTH}}$`
    ).test(cleaned)
  ) {
    return `GIFT-PS-${cleaned}`;
  }
  return cleaned;
}

/**
 * Audit #2 B4: the public validate endpoint returns this one message for
 * every invalid state (not found / void / pending / depleted / currency)
 * so responses cannot be used to enumerate live voucher codes.
 */
export const GENERIC_VOUCHER_VALIDATION_ERROR =
  "This gift voucher is invalid or has no remaining balance.";

export function publicVoucherValidationError(
  evaluation: Pick<VoucherApplicationResult, "valid">
): string | null {
  return evaluation.valid ? null : GENERIC_VOUCHER_VALIDATION_ERROR;
}

/**
 * Audit #2 B5: the non-atomic voucher redemption/restore fallback exists
 * strictly for Local Dev Mode. In production any RPC failure fails closed
 * instead of downgrading to racy check-then-act.
 */
export function resolveVoucherRpcFailure(params: {
  isLocalDevMode: boolean;
}): "local-fallback" | "fail-closed" {
  return params.isLocalDevMode ? "local-fallback" : "fail-closed";
}

/**
 * Audit #2 B7: restores into a void voucher are skipped entirely — no
 * balance change, no reversal row, not counted toward the restored total —
 * so callers know the voided voucher did not absorb the refund.
 */
export function resolveVoucherRestoreChunk(params: {
  voucherStatus: string | null | undefined;
  restorableCents: number;
  remainingToRestoreCents: number;
}): number {
  if (!params.voucherStatus || params.voucherStatus === "void") return 0;
  return Math.max(
    0,
    Math.min(params.remainingToRestoreCents, params.restorableCents)
  );
}

export interface VoucherApplicationResult {
  valid: boolean;
  error?: string;
  code?: string;
  availableBalanceCents: number;
  appliedCents: number;
  remainingCardChargeCents: number;
  remainingVoucherAfterCents: number;
  coversFullCharge: boolean;
}

/**
 * Pure validation & split-tender calculation for applying a gift voucher to
 * an integer-cent checkout charge.
 */
export function evaluateGiftVoucherApplication(params: {
  voucher: Pick<
    GiftVoucherRecord,
    "code" | "status" | "remaining_amount_cents" | "currency"
  > | null;
  chargeNowCents: number;
  currency?: string;
}): VoucherApplicationResult {
  const chargeNow = Math.max(0, Math.round(params.chargeNowCents || 0));
  const expectedCurrency = (params.currency || "CAD").toUpperCase();

  if (!params.voucher) {
    return {
      valid: false,
      error: "Gift voucher code not found.",
      availableBalanceCents: 0,
      appliedCents: 0,
      remainingCardChargeCents: chargeNow,
      remainingVoucherAfterCents: 0,
      coversFullCharge: false,
    };
  }

  if (params.voucher.status === "void") {
    return {
      valid: false,
      error: "This gift voucher has been voided.",
      availableBalanceCents: 0,
      appliedCents: 0,
      remainingCardChargeCents: chargeNow,
      remainingVoucherAfterCents: 0,
      coversFullCharge: false,
    };
  }

  const remaining = Math.max(
    0,
    Math.round(Number(params.voucher.remaining_amount_cents || 0))
  );

  if (params.voucher.status !== "active" || remaining <= 0) {
    return {
      valid: false,
      error: "This gift voucher has already been fully redeemed.",
      availableBalanceCents: 0,
      appliedCents: 0,
      remainingCardChargeCents: chargeNow,
      remainingVoucherAfterCents: 0,
      coversFullCharge: false,
    };
  }

  if (params.voucher.currency.toUpperCase() !== expectedCurrency) {
    return {
      valid: false,
      error: `This voucher is issued in ${params.voucher.currency.toUpperCase()} and cannot be redeemed for ${expectedCurrency} bookings.`,
      availableBalanceCents: remaining,
      appliedCents: 0,
      remainingCardChargeCents: chargeNow,
      remainingVoucherAfterCents: remaining,
      coversFullCharge: false,
    };
  }

  const appliedCents = Math.min(remaining, chargeNow);
  const remainingCardChargeCents = Math.max(0, chargeNow - appliedCents);
  const remainingVoucherAfterCents = Math.max(0, remaining - appliedCents);

  return {
    valid: true,
    code: params.voucher.code,
    availableBalanceCents: remaining,
    appliedCents,
    remainingCardChargeCents,
    remainingVoucherAfterCents,
    coversFullCharge: chargeNow > 0 && remainingCardChargeCents === 0,
  };
}
