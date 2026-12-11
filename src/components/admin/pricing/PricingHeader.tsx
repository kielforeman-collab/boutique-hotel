"use client";

import { AlertTriangle } from "lucide-react";
import type {
  PromoCodeRecord,
  RateRuleRecord,
  StayAddonRecord,
} from "@/lib/types/revenue";

export default function PricingHeader({
  rateRules,
  promoCodes,
  stayAddons,
  schemaReady,
}: {
  rateRules: RateRuleRecord[];
  promoCodes: PromoCodeRecord[];
  stayAddons: StayAddonRecord[];
  schemaReady: boolean;
}) {
  return (
    <>
    {/* Header */}
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-outline-variant pb-6">
      <div>
        <p className="font-label text-label-sm uppercase text-secondary mb-1">
          Revenue &amp; Yield Controls
        </p>
        <h1 className="font-headline text-display-md-mobile md:text-headline-lg text-on-surface">
          Dynamic Pricing, Promos &amp; Add-Ons
        </h1>
        <p className="font-body text-body-md text-on-surface-variant mt-1">
          Manage seasonal or weekend nightly adjustments, direct-booking promo
          codes, and curated checkout enhancements.
        </p>
      </div>

      {/* Summary Counters */}
      <div className="flex flex-wrap gap-3">
        <div className="rounded-md bg-surface-container-lowest border border-outline-variant px-4 py-2.5">
          <p className="font-label text-[10px] uppercase text-on-surface-variant">
            Active Rules
          </p>
          <p className="font-headline text-headline-md text-primary tabular-nums">
            {rateRules.filter((r) => r.is_active).length}
          </p>
        </div>
        <div className="rounded-md bg-surface-container-lowest border border-outline-variant px-4 py-2.5">
          <p className="font-label text-[10px] uppercase text-on-surface-variant">
            Active Promos
          </p>
          <p className="font-headline text-headline-md text-primary tabular-nums">
            {promoCodes.filter((p) => p.is_active).length}
          </p>
        </div>
        <div className="rounded-md bg-surface-container-lowest border border-outline-variant px-4 py-2.5">
          <p className="font-label text-[10px] uppercase text-on-surface-variant">
            Live Add-Ons
          </p>
          <p className="font-headline text-headline-md text-primary tabular-nums">
            {stayAddons.filter((a) => a.is_active).length}
          </p>
        </div>
      </div>
    </div>

    {!schemaReady && (
      <div className="rounded-md bg-secondary-container/60 border border-secondary/30 p-4 flex items-start gap-3 text-on-secondary-container">
        <AlertTriangle className="h-5 w-5 text-secondary shrink-0 mt-0.5" />
        <div className="font-body text-body-sm">
          <p className="font-semibold">
            Dynamic pricing tables have not been migrated in Supabase yet.
          </p>
          <p className="mt-0.5">
            Run{" "}
            <code className="font-label text-xs">
              supabase/migrations/20261210_dynamic_pricing_promos_addons.sql
            </code>{" "}
            via the Setup Wizard or Supabase SQL editor to enable saving.
          </p>
        </div>
      </div>
    )}
    </>
  );
}
