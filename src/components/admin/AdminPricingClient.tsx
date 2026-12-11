"use client";

import { useState, useTransition } from "react";
import type {
  PromoCodeRecord,
  RateRuleRecord,
  StayAddonRecord,
} from "@/lib/types/revenue";
import type { GiftVoucherRecord } from "@/lib/types/vouchers";
import type { RoomOption, TabKey } from "./pricing/pricingTypes";
import { useGiftVouchers } from "./pricing/useGiftVouchers";
import { usePromoCodes } from "./pricing/usePromoCodes";
import { useRateRules } from "./pricing/useRateRules";
import { useStayAddons } from "./pricing/useStayAddons";
import AddonsTab from "./pricing/AddonsTab";
import PricingHeader from "./pricing/PricingHeader";
import PricingTabs from "./pricing/PricingTabs";
import PromosTab from "./pricing/PromosTab";
import RatesTab from "./pricing/RatesTab";
import VouchersTab from "./pricing/VouchersTab";

interface AdminPricingClientProps {
  rooms: RoomOption[];
  initialRateRules: RateRuleRecord[];
  initialPromoCodes: PromoCodeRecord[];
  initialStayAddons: StayAddonRecord[];
  initialGiftVouchers?: GiftVoucherRecord[];
  currency: string;
  schemaReady: boolean;
}

export default function AdminPricingClient({
  rooms,
  initialRateRules,
  initialPromoCodes,
  initialStayAddons,
  initialGiftVouchers = [],
  currency,
  schemaReady,
}: AdminPricingClientProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("rates");
  const [isPending, startTransition] = useTransition();
  const rates = useRateRules(initialRateRules, currency, startTransition);
  const promos = usePromoCodes(initialPromoCodes, startTransition);
  const addons = useStayAddons(initialStayAddons, startTransition);
  const vouchers = useGiftVouchers(initialGiftVouchers, startTransition);

  return (
    <div className="space-y-8">
      <PricingHeader
        rateRules={rates.rateRules}
        promoCodes={promos.promoCodes}
        stayAddons={addons.stayAddons}
        schemaReady={schemaReady}
      />

      <PricingTabs
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        rateRules={rates.rateRules}
        promoCodes={promos.promoCodes}
        stayAddons={addons.stayAddons}
        giftVouchers={vouchers.giftVouchers}
      />

      {/* TAB 1: DYNAMIC RATE RULES */}
      {activeTab === "rates" && (
        <RatesTab
          rates={rates}
          rooms={rooms}
          currency={currency}
          isPending={isPending}
        />
      )}

      {/* TAB 2: PROMO CODES */}
      {activeTab === "promos" && (
        <PromosTab promos={promos} currency={currency} isPending={isPending} />
      )}

      {/* TAB 3: STAY ADD-ONS */}
      {activeTab === "addons" && (
        <AddonsTab addons={addons} currency={currency} isPending={isPending} />
      )}

      {/* TAB 4: DIGITAL GIFT VOUCHERS */}
      {activeTab === "vouchers" && (
        <VouchersTab
          vouchers={vouchers}
          currency={currency}
          isPending={isPending}
        />
      )}
    </div>
  );
}
