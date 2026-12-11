/** @format */
"use client";

import { Check, Gift } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { StayPricingBreakdown } from "@/lib/types/payments";
import type { StayAddonRecord } from "@/lib/types/revenue";

interface StayAddonsSectionProps {
  availableAddons: StayAddonRecord[];
  selectedAddonIds: string[];
  toggleAddon: (addonId: string) => void;
  datesSelected: boolean;
  pricing: StayPricingBreakdown;
  currency: string;
}

export function StayAddonsSection({
  availableAddons,
  selectedAddonIds,
  toggleAddon,
  datesSelected,
  pricing,
  currency,
}: StayAddonsSectionProps) {
  return (
    <>
    {/* 2b. Curated Stay Add-Ons */}
    {availableAddons.length > 0 && (
      <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-secondary-container p-2 rounded-sm text-secondary">
              <Gift size={18} />
            </div>
            <div>
              <h2 className="font-headline text-headline-md text-on-surface">
                Curated Stay Enhancements
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Personalize your arrival with private transfers, late
                departure, or in-suite offerings.
              </p>
            </div>
          </div>
          {selectedAddonIds.length > 0 && (
            <span className="font-label text-[10px] uppercase px-2.5 py-1 rounded-full bg-secondary-container text-on-secondary-container">
              {selectedAddonIds.length} Selected
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {availableAddons.map((addon) => {
            const isSelected = selectedAddonIds.includes(addon.id);
            const unitLabel =
              addon.pricing_mode === "per_night"
                ? "/ night"
                : "/ stay";
            const estimatedTotal =
              addon.pricing_mode === "per_night" && datesSelected
                ? addon.price_cents * pricing.nights
                : addon.price_cents;

            return (
              <button
                key={addon.id}
                type="button"
                onClick={() => toggleAddon(addon.id)}
                className={`text-left p-4 rounded-md border transition-all flex flex-col justify-between gap-3 ${
                  isSelected
                    ? "border-primary bg-surface-container-low ring-1 ring-primary"
                    : "border-outline-variant bg-surface-bright hover:border-primary/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-body text-title-md text-on-surface">
                      {addon.name}
                    </p>
                    {addon.description && (
                      <p className="font-body text-body-sm text-on-surface-variant leading-snug">
                        {addon.description}
                      </p>
                    )}
                  </div>
                  <span
                    className={`w-5 h-5 rounded-sm border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      isSelected
                        ? "bg-primary border-primary text-on-primary"
                        : "border-outline bg-surface-container-lowest"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                  </span>
                </div>

                <div className="flex items-baseline justify-between pt-2 border-t border-outline-variant/60">
                  <span className="font-label text-label-sm uppercase text-primary tabular-nums">
                    +{formatCurrency(addon.price_cents, currency)}{" "}
                    <span className="text-on-surface-variant">
                      {unitLabel}
                    </span>
                  </span>
                  {isSelected &&
                    addon.pricing_mode === "per_night" &&
                    datesSelected &&
                    pricing.nights > 1 && (
                      <span className="font-label text-[10px] uppercase text-secondary tabular-nums">
                        {formatCurrency(estimatedTotal, currency)} total
                      </span>
                    )}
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
