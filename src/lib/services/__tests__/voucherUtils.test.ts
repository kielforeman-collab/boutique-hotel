import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  GENERIC_VOUCHER_VALIDATION_ERROR,
  evaluateGiftVoucherApplication,
  generateGiftVoucherCode,
  normalizeGiftVoucherCode,
  publicVoucherValidationError,
  resolveVoucherRestoreChunk,
  resolveVoucherRpcFailure,
} from "../voucherUtils.ts";
import { buildGiftVoucherEmail } from "../emailUtils.ts";

describe("voucherUtils", () => {
  it("generates 10-char codes and normalizes legacy 6-char codes (audit #2 B4)", () => {
    const code = generateGiftVoucherCode();
    assert.match(code, /^GIFT-PS-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{10}$/);
    // Legacy 6-char formats keep validating
    assert.equal(normalizeGiftVoucherCode(" gift-ps-7k4m92 "), "GIFT-PS-7K4M92");
    assert.equal(normalizeGiftVoucherCode("7k4m92"), "GIFT-PS-7K4M92");
    assert.equal(normalizeGiftVoucherCode("ps-7k4m92"), "GIFT-PS-7K4M92");
    // New 10-char formats in every shorthand
    assert.equal(
      normalizeGiftVoucherCode(" gift-ps-7k4m92xq8d "),
      "GIFT-PS-7K4M92XQ8D"
    );
    assert.equal(normalizeGiftVoucherCode("7k4m92xq8d"), "GIFT-PS-7K4M92XQ8D");
    assert.equal(
      normalizeGiftVoucherCode("ps-7k4m92xq8d"),
      "GIFT-PS-7K4M92XQ8D"
    );
  });

  it("collapses every invalid state into one public error (audit #2 B4)", () => {
    const base = { chargeNowCents: 10000, currency: "CAD" };
    const invalidEvaluations = [
      evaluateGiftVoucherApplication({ ...base, voucher: null }),
      evaluateGiftVoucherApplication({
        ...base,
        voucher: {
          code: "GIFT-PS-VOID99",
          status: "void",
          remaining_amount_cents: 25000,
          currency: "CAD",
        },
      }),
      evaluateGiftVoucherApplication({
        ...base,
        voucher: {
          code: "GIFT-PS-PEND99",
          status: "pending",
          remaining_amount_cents: 25000,
          currency: "CAD",
        },
      }),
      evaluateGiftVoucherApplication({
        ...base,
        voucher: {
          code: "GIFT-PS-ZERO99",
          status: "active",
          remaining_amount_cents: 0,
          currency: "CAD",
        },
      }),
      evaluateGiftVoucherApplication({
        ...base,
        voucher: {
          code: "GIFT-PS-USD999",
          status: "active",
          remaining_amount_cents: 25000,
          currency: "USD",
        },
      }),
    ];
    for (const evaluation of invalidEvaluations) {
      assert.equal(evaluation.valid, false);
      assert.equal(
        publicVoucherValidationError(evaluation),
        GENERIC_VOUCHER_VALIDATION_ERROR
      );
    }
    const valid = evaluateGiftVoucherApplication({
      ...base,
      voucher: {
        code: "GIFT-PS-ABC234",
        status: "active",
        remaining_amount_cents: 25000,
        currency: "CAD",
      },
    });
    assert.equal(publicVoucherValidationError(valid), null);
  });

  it("fails closed in production, falls back only in local dev (audit #2 B5)", () => {
    assert.equal(
      resolveVoucherRpcFailure({ isLocalDevMode: true }),
      "local-fallback"
    );
    assert.equal(
      resolveVoucherRpcFailure({ isLocalDevMode: false }),
      "fail-closed"
    );
  });

  it("skips void vouchers in restore accounting (audit #2 B7)", () => {
    assert.equal(
      resolveVoucherRestoreChunk({
        voucherStatus: "void",
        restorableCents: 15000,
        remainingToRestoreCents: 15000,
      }),
      0
    );
    assert.equal(
      resolveVoucherRestoreChunk({
        voucherStatus: null,
        restorableCents: 15000,
        remainingToRestoreCents: 15000,
      }),
      0
    );
    assert.equal(
      resolveVoucherRestoreChunk({
        voucherStatus: "redeemed",
        restorableCents: 15000,
        remainingToRestoreCents: 10000,
      }),
      10000
    );
    assert.equal(
      resolveVoucherRestoreChunk({
        voucherStatus: "active",
        restorableCents: 8000,
        remainingToRestoreCents: 10000,
      }),
      8000
    );
  });

  it("computes partial and full ($0 Square bypass) voucher redemptions accurately", () => {
    // Partial redemption: $150 voucher against $260 deposit
    const partial = evaluateGiftVoucherApplication({
      voucher: {
        code: "GIFT-PS-ABC234",
        status: "active",
        remaining_amount_cents: 15000,
        currency: "CAD",
      },
      chargeNowCents: 26000,
      currency: "CAD",
    });
    assert.equal(partial.valid, true);
    assert.equal(partial.appliedCents, 15000);
    assert.equal(partial.remainingCardChargeCents, 11000);
    assert.equal(partial.remainingVoucherAfterCents, 0);
    assert.equal(partial.coversFullCharge, false);

    // Full coverage: $500 voucher against $320 stay -> $0 Square charge, $180 left on voucher
    const full = evaluateGiftVoucherApplication({
      voucher: {
        code: "GIFT-PS-XYZ789",
        status: "active",
        remaining_amount_cents: 50000,
        currency: "CAD",
      },
      chargeNowCents: 32000,
      currency: "CAD",
    });
    assert.equal(full.valid, true);
    assert.equal(full.appliedCents, 32000);
    assert.equal(full.remainingCardChargeCents, 0);
    assert.equal(full.remainingVoucherAfterCents, 18000);
    assert.equal(full.coversFullCharge, true);

    // Rejects void / depleted / wrong currency vouchers
    assert.equal(
      evaluateGiftVoucherApplication({
        voucher: {
          code: "GIFT-PS-VOID99",
          status: "void",
          remaining_amount_cents: 25000,
          currency: "CAD",
        },
        chargeNowCents: 20000,
      }).valid,
      false
    );
    assert.equal(
      evaluateGiftVoucherApplication({
        voucher: {
          code: "GIFT-PS-ZERO00",
          status: "redeemed",
          remaining_amount_cents: 0,
          currency: "CAD",
        },
        chargeNowCents: 20000,
      }).valid,
      false
    );
  });

  it("renders escaped gift voucher delivery email", () => {
    const email = buildGiftVoucherEmail({
      hotelName: "Pender & Silk",
      hotelAddress: "142 East Pender St, Vancouver, BC V6A 1T3",
      hotelPhone: "+1 604 555 0142",
      hotelEmail: "concierge@penderandsilk.ca",
      code: "GIFT-PS-9K4M2B",
      amountCents: 25000,
      currency: "CAD",
      purchaserName: `Elena <Wu>`,
      recipientName: "Marcus",
      personalMessage: "Enjoy a weekend in Chinatown!",
      roomsUrl: "https://penderandsilk.ca/rooms",
    });

    assert.match(email.subject, /CAD \$250\.00/);
    assert.ok(email.html.includes("GIFT-PS-9K4M2B"));
    assert.ok(email.html.includes("Elena &lt;Wu&gt;"));
    assert.ok(email.text.includes("GIFT-PS-9K4M2B"));
  });
});
