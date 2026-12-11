import { useState, type TransitionStartFunction } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createStayAddon,
  toggleStayAddonActive,
  deleteStayAddon,
} from "@/lib/services/adminPricingAction";
import type {
  AddonPricingMode,
  StayAddonRecord,
} from "@/lib/types/revenue";

export function useStayAddons(
  initialStayAddons: StayAddonRecord[],
  startTransition: TransitionStartFunction
) {
  const router = useRouter();
  const [stayAddons, setStayAddons] =
    useState<StayAddonRecord[]>(initialStayAddons);

  // --- Stay Add-On Form State ---
  const [addonName, setAddonName] = useState("");
  const [addonDescription, setAddonDescription] = useState("");
  const [addonPriceDollars, setAddonPriceDollars] = useState("45");
  const [addonMode, setAddonMode] = useState<AddonPricingMode>("per_stay");
  const [addonSortOrder, setAddonSortOrder] = useState("10");

  // --- Stay Add-On Handlers ---
  const handleCreateAddon = (e: React.FormEvent) => {
    e.preventDefault();
    const numericPrice = Number(addonPriceDollars);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      toast.error("Please enter a valid price.");
      return;
    }

    startTransition(async () => {
      const res = await createStayAddon({
        name: addonName.trim(),
        description: addonDescription.trim(),
        price_cents: Math.round(numericPrice * 100),
        pricing_mode: addonMode,
        sort_order: Number(addonSortOrder) || 0,
        is_active: true,
      });

      if (!res.success || !res.addon) {
        toast.error(res.error || "Could not create stay add-on.");
        return;
      }

      setStayAddons((prev) =>
        [...prev, res.addon as StayAddonRecord].sort(
          (a, b) => a.sort_order - b.sort_order
        )
      );
      setAddonName("");
      setAddonDescription("");
      toast.success("Stay add-on added to checkout.");
      router.refresh();
    });
  };

  const handleToggleAddon = (addon: StayAddonRecord) => {
    startTransition(async () => {
      const next = !addon.is_active;
      const res = await toggleStayAddonActive(addon.id, next);
      if (!res.success) {
        toast.error(res.error || "Failed to update add-on.");
        return;
      }
      setStayAddons((prev) =>
        prev.map((a) => (a.id === addon.id ? { ...a, is_active: next } : a))
      );
      toast.success(next ? "Add-on visible at checkout." : "Add-on hidden.");
      router.refresh();
    });
  };

  const handleDeleteAddon = (id: string) => {
    startTransition(async () => {
      const res = await deleteStayAddon(id);
      if (!res.success) {
        toast.error(res.error || "Failed to delete add-on.");
        return;
      }
      setStayAddons((prev) => prev.filter((a) => a.id !== id));
      toast.success("Add-on deleted.");
      router.refresh();
    });
  };

  return {
    stayAddons,
    addonName,
    setAddonName,
    addonDescription,
    setAddonDescription,
    addonPriceDollars,
    setAddonPriceDollars,
    addonMode,
    setAddonMode,
    addonSortOrder,
    setAddonSortOrder,
    handleCreateAddon,
    handleToggleAddon,
    handleDeleteAddon,
  };
}
