"use client";

import { Loader2, Plus, Power, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { AddonPricingMode } from "@/lib/types/revenue";
import type { useStayAddons } from "./useStayAddons";

export default function AddonsTab({
  addons,
  currency,
  isPending,
}: {
  addons: ReturnType<typeof useStayAddons>;
  currency: string;
  isPending: boolean;
}) {
  const {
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
  } = addons;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreateAddon}
        className="lg:col-span-5 bg-surface-container-lowest rounded-md border border-outline-variant p-6 space-y-4"
      >
        <h2 className="font-headline text-headline-md text-on-surface">
          Add Stay Enhancement
        </h2>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Add-On Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Private YVR Sedan Transfer"
            value={addonName}
            onChange={(e) => setAddonName(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Description
          </label>
          <textarea
            rows={2}
            placeholder="Short editorial description shown during guest checkout..."
            value={addonDescription}
            onChange={(e) => setAddonDescription(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Price ({currency}) *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={addonPriceDollars}
              onChange={(e) => setAddonPriceDollars(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Pricing Mode
            </label>
            <select
              value={addonMode}
              onChange={(e) =>
                setAddonMode(e.target.value as AddonPricingMode)
              }
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="per_stay">Per Stay</option>
              <option value="per_night">Per Night</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Sort Order
            </label>
            <input
              type="number"
              min={0}
              max={999}
              value={addonSortOrder}
              onChange={(e) => setAddonSortOrder(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 font-body text-label-lg transition-colors disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Add Stay Enhancement
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {stayAddons.length === 0 ? (
          <div className="rounded-md bg-surface-container-lowest border border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
            No checkout add-ons configured yet. Add curated upgrades like
            late check-out, airport transfers, or valet parking.
          </div>
        ) : (
          stayAddons.map((addon) => (
            <div
              key={addon.id}
              className={`rounded-md bg-surface-container-lowest border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                addon.is_active
                  ? "border-outline-variant"
                  : "border-outline-variant/50 opacity-65"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-body text-title-md text-on-surface">
                    {addon.name}
                  </span>
                  <span className="font-label text-[11px] uppercase px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-primary tabular-nums">
                    {formatCurrency(addon.price_cents, currency)}{" "}
                    {addon.pricing_mode === "per_night"
                      ? "/ night"
                      : "/ stay"}
                  </span>
                </div>
                {addon.description && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {addon.description}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleAddon(addon)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[10px] uppercase border transition-colors ${
                    addon.is_active
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-primary"
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {addon.is_active ? "Visible" : "Hidden"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDeleteAddon(addon.id)}
                  aria-label={`Delete ${addon.name}`}
                  className="p-2 rounded-sm border border-outline-variant text-on-surface-variant hover:text-error hover:border-error transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
