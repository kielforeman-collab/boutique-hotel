/** @format */
"use client";

import Image from "next/image";
import { CheckCircle, ShieldCheck, Sparkles, Tag, X } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { StayPricingBreakdown } from "@/lib/types/payments";
import type { DynamicPricingSummary } from "@/lib/types/revenue";
import type {
  AvailabilityResponse,
  RoomSnapshot,
} from "@/components/checkout/checkoutTypes";
import type { PromoAndVoucherState } from "@/components/checkout/usePromoAndVoucher";

interface OrderSummaryProps {
  room: RoomSnapshot;
  pricing: StayPricingBreakdown;
  policy: AvailabilityResponse["policy"];
  currency: string;
  datesSelected: boolean;
  dynamicPricing: DynamicPricingSummary | undefined;
  promo: PromoAndVoucherState;
  refreshing: boolean;
}

export function OrderSummary({
  room,
  pricing,
  policy,
  currency,
  datesSelected,
  dynamicPricing,
  promo,
  refreshing,
}: OrderSummaryProps) {
  const {
    promoInput,
    setPromoInput,
    appliedPromoCode,
    handleApplyPromo,
    handleClearPromo,
    voucherInput,
    setVoucherInput,
    appliedVoucher,
    voucherError,
    checkingVoucher,
    handleApplyVoucher,
    handleClearVoucher,
  } = promo;

  return (
<>
    {/* Right Side: Itemized CAD Order Summary */}
    <div className="lg:col-span-4">
      <div className="bg-surface-container-lowest rounded-md border border-outline-variant overflow-hidden sticky top-28">
        <div className="relative h-48 w-full">
          <Image
            src={room.image_url}
            alt={room.name}
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/85 via-primary/25 to-transparent" />
          <div className="absolute bottom-4 left-6 text-on-primary">
            <p className="font-label text-[10px] uppercase tracking-widest text-secondary-container mb-1">
              {room.category || "Boutique Suite"}
            </p>
            <h3 className="font-headline text-headline-md text-on-primary">
              {room.name}
            </h3>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="space-y-2">
            <div className="flex justify-between items-center font-body text-body-md">
              <span className="text-on-surface-variant">
                Avg. Nightly Rate
              </span>
              <span className="font-semibold text-on-surface tabular-nums">
                {formatCurrency(pricing.nightlyRateCents, currency)}
              </span>
            </div>

            <div className="flex justify-between items-center font-body text-body-md">
              <span className="text-on-surface-variant">Duration</span>
              <span className="font-semibold text-on-surface tabular-nums">
                {datesSelected
                  ? `${pricing.nights} ${pricing.nights === 1 ? "Night" : "Nights"}`
                  : "Select dates"}
              </span>
            </div>
          </div>

          {/* Applied Dynamic Rate Rules */}
          {datesSelected &&
            dynamicPricing &&
            dynamicPricing.appliedRateRules.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {dynamicPricing.appliedRateRules.map((ruleName) => (
                  <span
                    key={ruleName}
                    className="inline-flex items-center gap-1 rounded-full bg-surface-container-low border border-outline-variant px-2.5 py-0.5 font-label text-[10px] uppercase text-primary"
                  >
                    <Sparkles className="h-3 w-3 text-secondary" />
                    {ruleName}
                  </span>
                ))}
              </div>
            )}

          {/* Promo Code Input */}
          <div className="pt-4 border-t border-outline-variant space-y-2.5">
            <label
              htmlFor="promo-code-input"
              className="font-label text-[10px] uppercase text-on-surface-variant flex items-center gap-1.5"
            >
              <Tag className="h-3.5 w-3.5 text-secondary" />
              Promo Code
            </label>

            <form onSubmit={handleApplyPromo} className="flex gap-2">
              <input
                id="promo-code-input"
                type="text"
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                placeholder="e.g. DIRECT10"
                maxLength={32}
                className="flex-1 min-w-0 rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-label text-label-sm uppercase text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={refreshing}
                className="rounded-sm bg-primary hover:bg-primary-container text-on-primary px-3.5 py-2 font-label text-[11px] uppercase transition-colors disabled:opacity-50"
              >
                Apply
              </button>
            </form>

            {dynamicPricing?.promoCode &&
              dynamicPricing.discountCents > 0 && (
                <div className="flex items-center justify-between gap-2 rounded-sm bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                  <div className="min-w-0">
                    <p className="font-label text-[10px] uppercase font-semibold truncate">
                      {dynamicPricing.promoCode} Applied
                    </p>
                    <p className="font-body text-[11px] text-emerald-800">
                      Saved{" "}
                      {formatCurrency(
                        dynamicPricing.discountCents,
                        currency
                      )}{" "}
                      ({dynamicPricing.promoLabel})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleClearPromo}
                    aria-label="Remove promo code"
                    className="p-1 text-emerald-700 hover:text-emerald-950"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

            {appliedPromoCode && dynamicPricing?.promoError && (
              <div className="flex items-center justify-between gap-2 rounded-sm bg-error-container border border-error/30 px-3 py-2 text-xs text-on-error-container">
                <span className="font-body leading-snug">
                  {dynamicPricing.promoError}
                </span>
                <button
                  type="button"
                  onClick={handleClearPromo}
                  aria-label="Clear invalid promo code"
                  className="p-1 text-error hover:text-on-error-container shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Gift Voucher / Stay Certificate Input */}
          <div className="pt-4 border-t border-outline-variant space-y-2">
            <label
              htmlFor="gift-voucher-input"
              className="font-label text-[10px] uppercase text-on-surface-variant block"
            >
              Gift Voucher / Stay Certificate
            </label>
            <form onSubmit={handleApplyVoucher} className="flex gap-2">
              <input
                id="gift-voucher-input"
                type="text"
                value={voucherInput}
                onChange={(e) =>
                  setVoucherInput(e.target.value.toUpperCase())
                }
                placeholder="e.g. GIFT-PS-XXXXXXXXXX"
                maxLength={32}
                className="flex-1 min-w-0 rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-label text-label-sm uppercase text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={checkingVoucher}
                className="rounded-sm bg-secondary hover:bg-accent text-on-secondary px-3.5 py-2 font-label text-[11px] uppercase transition-colors disabled:opacity-50"
              >
                {checkingVoucher ? "..." : "Apply"}
              </button>
            </form>

            {appliedVoucher && (
              <div className="flex items-center justify-between gap-2 rounded-sm bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                <div className="min-w-0">
                  <p className="font-label text-[10px] uppercase font-semibold truncate">
                    {appliedVoucher.code} Applied
                  </p>
                  <p className="font-body text-[11px] text-emerald-800">
                    Applying{" "}
                    {formatCurrency(
                      Math.min(
                        appliedVoucher.availableBalanceCents,
                        pricing.chargeNowCents
                      ),
                      currency
                    )}{" "}
                    toward due today (Bal:{" "}
                    {formatCurrency(
                      appliedVoucher.availableBalanceCents,
                      currency
                    )}
                    )
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleClearVoucher}
                  aria-label="Remove gift voucher"
                  className="p-1 text-emerald-700 hover:text-emerald-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {voucherError && (
              <div className="flex items-center justify-between gap-2 rounded-sm bg-error-container border border-error/30 px-3 py-2 text-xs text-on-error-container">
                <span className="font-body leading-snug">
                  {voucherError}
                </span>
                <button
                  type="button"
                  onClick={handleClearVoucher}
                  aria-label="Clear voucher error"
                  className="p-1 text-error hover:text-on-error-container shrink-0"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Itemized Inclusive Tax, Add-On & Discount Breakdown */}
          <div className="pt-4 border-t border-outline-variant space-y-2.5">
            <p className="font-label text-[10px] uppercase text-on-surface-variant">
              Price Breakdown (Taxes &amp; Fees Included)
            </p>
            {pricing.stayLineItems.map((line) => (
              <div
                key={line.id}
                className="flex justify-between items-center font-body text-body-sm gap-2"
              >
                <span className="text-on-surface-variant">
                  {line.name}
                  {line.rate !== undefined
                    ? ` (${Number((line.rate * 100).toFixed(3))}%)`
                    : ""}
                </span>
                <span className="font-medium text-on-surface tabular-nums shrink-0">
                  {formatCurrency(line.amountCents, currency)}
                </span>
              </div>
            ))}
            {dynamicPricing && dynamicPricing.discountCents > 0 && (
              <div className="flex justify-between items-center font-body text-body-sm text-emerald-700 gap-2 pt-1">
                <span>
                  Promo Savings ({dynamicPricing.promoCode})
                </span>
                <span className="font-semibold tabular-nums shrink-0">
                  -{formatCurrency(dynamicPricing.discountCents, currency)}
                </span>
              </div>
            )}
          </div>

          <div className="h-[1px] bg-outline-variant w-full" />

          <div className="space-y-3">
            <div className="flex justify-between items-baseline">
              <span className="font-label text-[10px] uppercase text-on-surface-variant">
                Stay Total ({currency})
              </span>
              <span className="font-headline text-headline-md text-primary tabular-nums">
                {formatCurrency(pricing.totalCents, currency)}
              </span>
            </div>

            <div className="rounded-md bg-secondary-container/50 border border-secondary/30 p-4 space-y-1.5">
              <div className="flex justify-between items-baseline">
                <span className="font-label text-[10px] uppercase text-on-secondary-container">
                  Due Today (
                  {pricing.paymentPlan === "full"
                    ? "Full Stay"
                    : "1-Night Deposit"}
                  )
                </span>
                <span className="font-headline text-headline-md text-primary tabular-nums">
                  {formatCurrency(pricing.chargeNowCents, currency)}
                </span>
              </div>
              {pricing.remainingBalanceCents > 0 && (
                <div className="flex justify-between items-center font-body text-body-sm text-on-secondary-container/80 pt-1.5 border-t border-secondary/20">
                  <span>Remaining Balance</span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(
                      pricing.remainingBalanceCents,
                      currency
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2 font-label text-[10px] uppercase text-emerald-700">
              <CheckCircle size={14} /> Free cancellation until{" "}
              {policy.freeCancellationHours}h before check-in
            </div>
            <div className="flex items-center gap-2 font-label text-[10px] uppercase text-on-surface-variant">
              <ShieldCheck size={14} /> Official Square Receipt Emailed
              Instantly
            </div>
          </div>
        </div>
      </div>
    </div>
    </>
  );
}
