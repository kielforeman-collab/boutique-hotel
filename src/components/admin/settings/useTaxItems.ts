import { useMemo } from "react";
import { toast } from "sonner";
import { splitInclusiveTotalCents } from "@/lib/services/pricing";
import {
  CANADIAN_PROVINCE_TAX_PRESETS,
  type PublicHotelSettings,
  type TaxAndFeeItem,
} from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";

export function useTaxItems({
  settings,
  setSettings,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
}) {
  // Live preview of a CA$300.00/night inclusive suite using the current tax/fee list
  const samplePreview = useMemo(
    () =>
      splitInclusiveTotalCents(
        30000,
        settings.tax_and_fee_items,
        "Room Base Subtotal"
      ),
    [settings.tax_and_fee_items]
  );

  const applyProvincePreset = (code: string) => {
    const preset = CANADIAN_PROVINCE_TAX_PRESETS[code];
    if (!preset) return;
    setSettings((prev) => ({
      ...prev,
      currency: "CAD",
      timezone: preset.timezone,
      tax_and_fee_items: preset.items.map((item) => ({ ...item })),
    }));
    toast.success(`Applied ${preset.label} preset. Click Save to publish.`);
  };

  const updateTaxItem = (
    idx: number,
    patch: Partial<TaxAndFeeItem>
  ) => {
    setSettings((prev) => {
      const next = [...prev.tax_and_fee_items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, tax_and_fee_items: next };
    });
  };

  const addTaxItem = () => {
    setSettings((prev) => ({
      ...prev,
      tax_and_fee_items: [
        ...prev.tax_and_fee_items,
        {
          id: `item_${Date.now()}`,
          name: "New Tax or Fee",
          rate: 0.05,
          kind: "tax",
          active: true,
        },
      ],
    }));
  };

  const removeTaxItem = (idx: number) => {
    setSettings((prev) => ({
      ...prev,
      tax_and_fee_items: prev.tax_and_fee_items.filter((_, i) => i !== idx),
    }));
  };

  return {
    samplePreview,
    applyProvincePreset,
    updateTaxItem,
    addTaxItem,
    removeTaxItem,
  };
}
