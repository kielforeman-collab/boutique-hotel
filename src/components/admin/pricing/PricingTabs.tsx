"use client";

import type { Dispatch, SetStateAction } from "react";
import { Gift, Tag, TrendingUp } from "lucide-react";
import type {
  PromoCodeRecord,
  RateRuleRecord,
  StayAddonRecord,
} from "@/lib/types/revenue";
import type { GiftVoucherRecord } from "@/lib/types/vouchers";
import type { TabKey } from "./pricingTypes";

export default function PricingTabs({
  activeTab,
  setActiveTab,
  rateRules,
  promoCodes,
  stayAddons,
  giftVouchers,
}: {
  activeTab: TabKey;
  setActiveTab: Dispatch<SetStateAction<TabKey>>;
  rateRules: RateRuleRecord[];
  promoCodes: PromoCodeRecord[];
  stayAddons: StayAddonRecord[];
  giftVouchers: GiftVoucherRecord[];
}) {
  return (
    <>
    {/* Tabs */}
    <div className="flex flex-wrap gap-2 border-b border-outline-variant pb-3">
      <button
        type="button"
        onClick={() => setActiveTab("rates")}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-body text-label-lg transition-colors ${
          activeTab === "rates"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-primary"
        }`}
      >
        <TrendingUp className="h-4 w-4" />
        Rate Rules ({rateRules.length})
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("promos")}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-body text-label-lg transition-colors ${
          activeTab === "promos"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-primary"
        }`}
      >
        <Tag className="h-4 w-4" />
        Promo Codes ({promoCodes.length})
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("addons")}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-body text-label-lg transition-colors ${
          activeTab === "addons"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-primary"
        }`}
      >
        <Gift className="h-4 w-4" />
        Stay Add-Ons ({stayAddons.length})
      </button>
      <button
        type="button"
        onClick={() => setActiveTab("vouchers")}
        className={`inline-flex items-center gap-2 px-4 py-2 rounded-full font-body text-label-lg transition-colors ${
          activeTab === "vouchers"
            ? "bg-primary text-on-primary"
            : "bg-surface-container-lowest border border-outline-variant text-on-surface-variant hover:text-primary"
        }`}
      >
        <Gift className="h-4 w-4" />
        Gift Vouchers ({giftVouchers.length})
      </button>
    </div>
    </>
  );
}
