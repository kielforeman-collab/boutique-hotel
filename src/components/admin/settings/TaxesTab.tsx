"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import {
  CANADIAN_PROVINCE_TAX_PRESETS,
  type PublicHotelSettings,
} from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";
import type { useTaxItems } from "./useTaxItems";

export default function TaxesTab({
  settings,
  setSettings,
  tax,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
  tax: ReturnType<typeof useTaxItems>;
}) {
  const {
    samplePreview,
    applyProvincePreset,
    updateTaxItem,
    addTaxItem,
    removeTaxItem,
  } = tax;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-8 space-y-6">
        <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">
            Currency, Timezone & Hours
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Currency (ISO Code)
              </label>
              <select
                value={settings.currency}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, currency: e.target.value }))
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
              >
                <option value="CAD">CAD — Canadian Dollar (CA$)</option>
                <option value="USD">USD — US Dollar ($)</option>
                <option value="EUR">EUR — Euro (€)</option>
                <option value="GBP">GBP — British Pound (£)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Hotel Timezone
              </label>
              <select
                value={settings.timezone}
                onChange={(e) =>
                  setSettings((p) => ({ ...p, timezone: e.target.value }))
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
              >
                <option value="America/Vancouver">
                  America/Vancouver (PT — BC)
                </option>
                <option value="America/Toronto">
                  America/Toronto (ET — ON/QC)
                </option>
                <option value="America/Edmonton">
                  America/Edmonton (MT — AB)
                </option>
                <option value="America/Winnipeg">
                  America/Winnipeg (CT — MB)
                </option>
                <option value="America/Halifax">
                  America/Halifax (AT — NS/NB)
                </option>
                <option value="America/St_Johns">
                  America/St_Johns (NT — NL)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Standard Check-in Hour (0–23)
              </label>
              <input
                type="number"
                min={0}
                max={23}
                value={settings.checkin_hour}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    checkin_hour: Number(e.target.value),
                  }))
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700">
                Standard Check-out Hour (0–23)
              </label>
              <input
                type="number"
                min={0}
                max={23}
                value={settings.checkout_hour}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    checkout_hour: Number(e.target.value),
                  }))
                }
                className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
              />
            </div>
          </div>
        </section>

        <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Inclusive Tax & Fee Line Items
              </h2>
              <p className="text-xs text-slate-500">
                Back-calculated inclusively from advertised room rates and
                itemized separately on checkout & Square Orders.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={addTaxItem}
              className="rounded-xl text-xs font-bold"
            >
              <Plus className="h-4 w-4 mr-1" /> Add Line Item
            </Button>
          </div>

          {/* Canadian Province Presets */}
          <div className="flex flex-wrap gap-2">
            {Object.entries(CANADIAN_PROVINCE_TAX_PRESETS).map(
              ([code, preset]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => applyProvincePreset(code)}
                  className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 hover:text-amber-900 text-slate-700 transition"
                >
                  {code}: {preset.label.split("(")[1]?.replace(")", "")}
                </button>
              )
            )}
          </div>

          <div className="space-y-3">
            {settings.tax_and_fee_items.map((item, idx) => (
              <div
                key={item.id}
                className="grid grid-cols-12 gap-3 items-center p-3.5 rounded-2xl bg-slate-50 border border-slate-200"
              >
                <input
                  type="text"
                  value={item.name}
                  onChange={(e) =>
                    updateTaxItem(idx, { name: e.target.value })
                  }
                  className="col-span-12 sm:col-span-5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                />
                <div className="col-span-5 sm:col-span-3 flex items-center gap-1">
                  <input
                    type="number"
                    step="0.001"
                    min={0}
                    max={50}
                    value={Number((item.rate * 100).toFixed(4))}
                    onChange={(e) =>
                      updateTaxItem(idx, {
                        rate: Math.max(0, Number(e.target.value) / 100),
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                  />
                  <span className="text-xs font-bold text-slate-400">%</span>
                </div>
                <select
                  value={item.kind}
                  onChange={(e) =>
                    updateTaxItem(idx, {
                      kind: e.target.value === "fee" ? "fee" : "tax",
                    })
                  }
                  className="col-span-4 sm:col-span-2 px-2 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold"
                >
                  <option value="tax">Tax</option>
                  <option value="fee">Fee</option>
                </select>
                <div className="col-span-3 sm:col-span-2 flex items-center justify-end gap-2">
                  <input
                    type="checkbox"
                    checked={item.active}
                    onChange={(e) =>
                      updateTaxItem(idx, { active: e.target.checked })
                    }
                    title="Active"
                    className="h-4 w-4 accent-amber-600"
                  />
                  <button
                    type="button"
                    onClick={() => removeTaxItem(idx)}
                    className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Live Calculation Preview */}
      <div className="lg:col-span-4">
        <div className="bg-slate-950 text-white rounded-3xl p-6 space-y-5 sticky top-28">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-amber-400">
              Live Inclusive Math Preview
            </p>
            <h3 className="text-lg font-bold mt-1">
              Sample {formatCurrency(30000, settings.currency)} / Night
            </h3>
          </div>
          <div className="space-y-2.5 text-xs">
            {samplePreview.lineItems.map((line) => (
              <div
                key={line.id}
                className="flex justify-between text-slate-300"
              >
                <span>
                  {line.name}
                  {line.rate !== undefined
                    ? ` (${Number((line.rate * 100).toFixed(3))}%)`
                    : ""}
                </span>
                <span className="font-bold text-white">
                  {formatCurrency(line.amountCents, settings.currency)}
                </span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t border-white/10 flex justify-between items-baseline">
            <span className="text-xs font-bold text-slate-400">
              Guest Total
            </span>
            <span className="text-xl font-black text-amber-400">
              {formatCurrency(30000, settings.currency)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
