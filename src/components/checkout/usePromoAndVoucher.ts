/** @format */
"use client";

import { useState } from "react";
import { toast } from "sonner";

/**
 * Promo code, gift voucher & curated stay add-ons state for checkout.
 * `chargeNowCents` is the current due-today amount, used when validating
 * a gift voucher against the stay total.
 */
export function usePromoAndVoucher(chargeNowCents: number) {
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);
  const [promoInput, setPromoInput] = useState("");
  const [appliedPromoCode, setAppliedPromoCode] = useState("");
  const [voucherInput, setVoucherInput] = useState("");
  const [appliedVoucher, setAppliedVoucher] = useState<{
    code: string;
    availableBalanceCents: number;
    currency: string;
  } | null>(null);
  const [voucherError, setVoucherError] = useState<string | null>(null);
  const [checkingVoucher, setCheckingVoucher] = useState(false);
  const addonQueryKey = selectedAddonIds.join(",");

  const toggleAddon = (addonId: string) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  };

  const handleApplyPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = promoInput.trim().toUpperCase();
    setAppliedPromoCode(cleaned);
    if (!cleaned) {
      toast.info("Promo code cleared.");
    }
  };

  const handleApplyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = voucherInput.trim().toUpperCase();
    if (!cleaned) {
      setAppliedVoucher(null);
      setVoucherError(null);
      return;
    }
    setVoucherError(null);
    setCheckingVoucher(true);
    try {
      const res = await fetch("/api/gift-vouchers/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cleaned,
          chargeNowCents,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.valid) {
        setAppliedVoucher(null);
        setVoucherError(json.error || "Invalid gift voucher code.");
        return;
      }
      setAppliedVoucher({
        code: json.code,
        availableBalanceCents: Number(json.availableBalanceCents || 0),
        currency: String(json.currency || "CAD"),
      });
      toast.success(`Gift voucher ${json.code} applied!`);
    } catch {
      setVoucherError("Could not validate gift voucher right now.");
    } finally {
      setCheckingVoucher(false);
    }
  };

  const handleClearVoucher = () => {
    setVoucherInput("");
    setAppliedVoucher(null);
    setVoucherError(null);
  };

  const handleClearPromo = () => {
    setPromoInput("");
    setAppliedPromoCode("");
  };

  return {
    selectedAddonIds,
    addonQueryKey,
    toggleAddon,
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
  };
}

export type PromoAndVoucherState = ReturnType<typeof usePromoAndVoucher>;
