/** @format */
"use client";

import { Check, Tag } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { RatePlanKey } from "@/lib/services/ratePlanUtils";
import type { RatePlanQuote } from "@/components/checkout/checkoutTypes";

interface RatePlanSectionProps {
  datesSelected: boolean;
  ratePlanQuotes: RatePlanQuote[] | undefined;
  ratePlan: RatePlanKey;
  onSelectRatePlan: (plan: RatePlanQuote) => void;
  currency: string;
}

export function RatePlanSection({
  datesSelected,
  ratePlanQuotes,
  ratePlan,
  onSelectRatePlan,
  currency,
}: RatePlanSectionProps) {
  return (
    <>
    {/* 2c. Choose Your Rate Plan */}
    {datesSelected &&
      ratePlanQuotes &&
      ratePlanQuotes.length > 0 && (
        <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-5">
          <div className="flex items-center gap-3">
            <div className="bg-secondary-container p-2 rounded-sm text-secondary">
              <Tag size={18} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Choose Your Rate Plan
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Select flexible cancellation, save 12% with Advance
                Purchase, or include daily dim sum breakfast.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {ratePlanQuotes.map((plan) => {
              const active = ratePlan === plan.key;
              return (
                <button
                  key={plan.key}
                  type="button"
                  onClick={() => onSelectRatePlan(plan)}
                  className={`text-left p-4 rounded-md border transition-all flex flex-col justify-between gap-3 ${
                    active
                      ? "border-primary bg-surface-container-low ring-1 ring-primary"
                      : "border-outline-variant bg-surface-bright hover:border-primary/60"
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`font-label text-[10px] uppercase px-2 py-0.5 rounded-full ${
                          plan.key === "non_refundable"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : plan.key === "breakfast_included"
                              ? "bg-secondary-container text-on-secondary-container"
                              : "bg-surface-container text-primary"
                        }`}
                      >
                        {plan.badge}
                      </span>
                      {active && (
                        <Check className="h-4 w-4 text-primary shrink-0" />
                      )}
                    </div>
                    <p className="font-body text-title-md text-on-surface pt-0.5">
                      {plan.label}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant leading-snug">
                      {plan.description}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-outline-variant/60">
                    <p className="font-headline text-title-lg text-primary tabular-nums">
                      {formatCurrency(plan.totalCents, currency)}
                    </p>
                    <p className="font-label text-[10px] uppercase text-on-surface-variant tabular-nums">
                      {formatCurrency(plan.nightlyRateCents, currency)}{" "}
                      / night incl. tax
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
