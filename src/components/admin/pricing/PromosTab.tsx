"use client";

import { Loader2, Plus, Power, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { PromoDiscountType } from "@/lib/types/revenue";
import type { usePromoCodes } from "./usePromoCodes";

export default function PromosTab({
  promos,
  currency,
  isPending,
}: {
  promos: ReturnType<typeof usePromoCodes>;
  currency: string;
  isPending: boolean;
}) {
  const {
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
  } = promos;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreatePromo}
        className="lg:col-span-5 bg-surface-container-lowest rounded-md border border-outline-variant p-6 space-y-4"
      >
        <h2 className="font-headline text-headline-md text-on-surface">
          Create Promo Code
        </h2>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Code *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. DIRECT10 or WINTER50"
            value={promoCodeInput}
            onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2 font-label text-label-md uppercase text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Guest-Facing Description
          </label>
          <input
            type="text"
            placeholder="e.g. 10% off direct bookings"
            value={promoDescription}
            onChange={(e) => setPromoDescription(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Discount Type
            </label>
            <select
              value={promoDiscountType}
              onChange={(e) =>
                setPromoDiscountType(e.target.value as PromoDiscountType)
              }
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="percent">Percent Off (%)</option>
              <option value="fixed_cents">Fixed Amount ({currency})</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              {promoDiscountType === "percent"
                ? "Percent (1–80)"
                : `Amount (${currency})`}
            </label>
            <input
              type="number"
              min={1}
              max={promoDiscountType === "percent" ? 80 : 10000}
              step={promoDiscountType === "percent" ? "1" : "0.01"}
              required
              value={promoValueInput}
              onChange={(e) => setPromoValueInput(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Min Nights
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={promoMinNights}
              onChange={(e) => setPromoMinNights(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Max Uses (Blank = ∞)
            </label>
            <input
              type="number"
              min={1}
              placeholder="Unlimited"
              value={promoMaxUses}
              onChange={(e) => setPromoMaxUses(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Valid From
            </label>
            <input
              type="date"
              value={promoValidFrom}
              onChange={(e) => setPromoValidFrom(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Valid Until
            </label>
            <input
              type="date"
              value={promoValidTo}
              onChange={(e) => setPromoValidTo(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:border-primary"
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
          Create Promo Code
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {promoCodes.length === 0 ? (
          <div className="rounded-md bg-surface-container-lowest border border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
            No promo codes created yet. Create a direct-booking code such as{" "}
            <strong className="font-label text-primary">DIRECT10</strong>.
          </div>
        ) : (
          promoCodes.map((promo) => (
            <div
              key={promo.id}
              className={`rounded-md bg-surface-container-lowest border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                promo.is_active
                  ? "border-outline-variant"
                  : "border-outline-variant/50 opacity-65"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-label text-title-md uppercase text-primary bg-surface-container-low border border-outline-variant px-2.5 py-0.5 rounded-sm">
                    {promo.code}
                  </span>
                  <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {promo.discount_type === "percent"
                      ? `${promo.discount_value}% Off`
                      : `${formatCurrency(promo.discount_value, currency)} Off`}
                  </span>
                </div>
                {promo.description && (
                  <p className="font-body text-body-sm text-on-surface-variant">
                    {promo.description}
                  </p>
                )}
                <div className="flex flex-wrap gap-3 font-label text-[11px] text-on-surface-variant">
                  <span>Min {promo.min_nights} night(s)</span>
                  <span>
                    Redeemed: {promo.times_used}
                    {promo.max_uses !== null ? ` / ${promo.max_uses}` : ""}
                  </span>
                  {(promo.valid_from || promo.valid_to) && (
                    <span>
                      Window: {promo.valid_from || "Any"} →{" "}
                      {promo.valid_to || "Any"}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleTogglePromo(promo)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[10px] uppercase border transition-colors ${
                    promo.is_active
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-primary"
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {promo.is_active ? "Active" : "Disabled"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDeletePromo(promo.id)}
                  aria-label={`Delete ${promo.code}`}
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
