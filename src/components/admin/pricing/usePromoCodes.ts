import { useState, type TransitionStartFunction } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createPromoCode,
  togglePromoCodeActive,
  deletePromoCode,
} from "@/lib/services/adminPricingAction";
import type {
  PromoCodeRecord,
  PromoDiscountType,
} from "@/lib/types/revenue";

export function usePromoCodes(
  initialPromoCodes: PromoCodeRecord[],
  startTransition: TransitionStartFunction
) {
  const router = useRouter();
  const [promoCodes, setPromoCodes] =
    useState<PromoCodeRecord[]>(initialPromoCodes);

  // --- Promo Code Form State ---
  const [promoCodeInput, setPromoCodeInput] = useState("");
  const [promoDescription, setPromoDescription] = useState("");
  const [promoDiscountType, setPromoDiscountType] =
    useState<PromoDiscountType>("percent");
  const [promoValueInput, setPromoValueInput] = useState("10");
  const [promoMinNights, setPromoMinNights] = useState("1");
  const [promoValidFrom, setPromoValidFrom] = useState("");
  const [promoValidTo, setPromoValidTo] = useState("");
  const [promoMaxUses, setPromoMaxUses] = useState("");

  // --- Promo Code Handlers ---
  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(promoValueInput);
    if (!Number.isFinite(numericVal) || numericVal <= 0) {
      toast.error("Please enter a positive discount value.");
      return;
    }

    const discount_value =
      promoDiscountType === "percent"
        ? Math.round(numericVal)
        : Math.round(numericVal * 100);

    startTransition(async () => {
      const res = await createPromoCode({
        code: promoCodeInput.trim().toUpperCase(),
        description: promoDescription.trim(),
        discount_type: promoDiscountType,
        discount_value,
        min_nights: Math.max(1, Number(promoMinNights) || 1),
        valid_from: promoValidFrom || null,
        valid_to: promoValidTo || null,
        max_uses: promoMaxUses ? Math.max(1, Number(promoMaxUses)) : null,
        is_active: true,
      });

      if (!res.success || !res.promo) {
        toast.error(res.error || "Could not create promo code.");
        return;
      }

      setPromoCodes((prev) => [res.promo as PromoCodeRecord, ...prev]);
      setPromoCodeInput("");
      setPromoDescription("");
      toast.success(`Promo code ${(res.promo as PromoCodeRecord).code} created.`);
      router.refresh();
    });
  };

  const handleTogglePromo = (promo: PromoCodeRecord) => {
    startTransition(async () => {
      const next = !promo.is_active;
      const res = await togglePromoCodeActive(promo.id, next);
      if (!res.success) {
        toast.error(res.error || "Failed to update promo code.");
        return;
      }
      setPromoCodes((prev) =>
        prev.map((p) => (p.id === promo.id ? { ...p, is_active: next } : p))
      );
      toast.success(next ? "Promo code activated." : "Promo code disabled.");
      router.refresh();
    });
  };

  const handleDeletePromo = (id: string) => {
    startTransition(async () => {
      const res = await deletePromoCode(id);
      if (!res.success) {
        toast.error(res.error || "Failed to delete promo code.");
        return;
      }
      setPromoCodes((prev) => prev.filter((p) => p.id !== id));
      toast.success("Promo code deleted.");
      router.refresh();
    });
  };

  return {
    promoCodes,
    promoCodeInput,
    setPromoCodeInput,
    promoDescription,
    setPromoDescription,
    promoDiscountType,
    setPromoDiscountType,
    promoValueInput,
    setPromoValueInput,
    promoMinNights,
    setPromoMinNights,
    promoValidFrom,
    setPromoValidFrom,
    promoValidTo,
    setPromoValidTo,
    promoMaxUses,
    setPromoMaxUses,
    handleCreatePromo,
    handleTogglePromo,
    handleDeletePromo,
  };
}
