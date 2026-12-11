/** @format */
"use client";

import type { Dispatch, SetStateAction } from "react";
import { Sparkles } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type {
  PaymentPlan,
  StayPricingBreakdown,
} from "@/lib/types/payments";
import type { RatePlanKey } from "@/lib/services/ratePlanUtils";
import type { AvailabilityResponse } from "@/components/checkout/checkoutTypes";

interface PaymentScheduleSectionProps {
  isMultiNight: boolean;
  ratePlan: RatePlanKey;
  policy: AvailabilityResponse["policy"];
  paymentPlan: PaymentPlan;
  setPaymentPlan: Dispatch<SetStateAction<PaymentPlan>>;
  pricing: StayPricingBreakdown;
  currency: string;
}

export function PaymentScheduleSection({
  isMultiNight,
  ratePlan,
  policy,
  paymentPlan,
  setPaymentPlan,
  pricing,
  currency,
}: PaymentScheduleSectionProps) {
  return (
    <>
    {/* 3. Deposit vs Full Stay Choice (shown for refundable multi-night stays) */}
    {isMultiNight &&
      ratePlan !== "non_refundable" &&
      policy.requireOneNightDeposit &&
      policy.allowFullPaymentAtCheckout && (
        <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant">
          <div className="flex items-center gap-3 mb-6">
            <div className="bg-secondary-container p-2 rounded-sm text-secondary">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Payment Schedule
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                A 1-night deposit secures your suite. Settle any remaining
                balance online anytime or upon arrival.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              onClick={() => setPaymentPlan("deposit")}
              className={`text-left p-5 rounded-md border-2 transition-all ${
                paymentPlan === "deposit"
                  ? "border-primary bg-surface-container-low"
                  : "border-outline-variant bg-surface-bright hover:border-primary/60"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-body text-title-md text-on-surface">
                  Pay 1-Night Deposit Now
                </span>
                <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container">
                  Default
                </span>
              </div>
              <p className="font-headline text-headline-md text-primary tabular-nums">
                {formatCurrency(pricing.depositCents, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Remaining{" "}
                {formatCurrency(
                  Math.max(0, pricing.totalCents - pricing.depositCents),
                  currency
                )}{" "}
                due at property or via Square link.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setPaymentPlan("full")}
              className={`text-left p-5 rounded-md border-2 transition-all ${
                paymentPlan === "full"
                  ? "border-primary bg-surface-container-low"
                  : "border-outline-variant bg-surface-bright hover:border-primary/60"
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className="font-body text-title-md text-on-surface">
                  Pay Full Stay Now
                </span>
                <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-sm bg-emerald-100 text-emerald-800">
                  {pricing.nights} Nights
                </span>
              </div>
              <p className="font-headline text-headline-md text-primary tabular-nums">
                {formatCurrency(pricing.totalCents, currency)}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant mt-1">
                Zero balance remaining at check-in.
              </p>
            </button>
          </div>
        </section>
      )}
    </>
  );
}
