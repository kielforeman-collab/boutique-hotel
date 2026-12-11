"use client";

import type { PublicHotelSettings } from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";

export default function PolicyTab({
  settings,
  setSettings,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
}) {
  return (
    <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-6">
      <h2 className="text-lg font-bold text-slate-900">
        Deposit, Holds & Cancellation Rules
      </h2>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Free Cancellation Window (Hours before Check-In)
          </label>
          <input
            type="number"
            min={0}
            max={720}
            value={settings.free_cancellation_hours}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                free_cancellation_hours: Number(e.target.value),
              }))
            }
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
          />
          <p className="text-[11px] text-slate-400">
            Cancellations ≥ this window auto-refund 100%. Inside this
            window, the 1-night deposit is retained.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Checkout Room Hold TTL (Minutes)
          </label>
          <input
            type="number"
            min={5}
            max={120}
            value={settings.hold_ttl_minutes}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                hold_ttl_minutes: Number(e.target.value),
              }))
            }
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
          />
          <p className="text-[11px] text-slate-400">
            Abandoned Square Hosted Checkout sessions release inventory
            automatically after this duration.
          </p>
        </div>
      </div>

      <div className="space-y-3 pt-2">
        <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Require 1-Night Square Deposit Upfront
            </p>
            <p className="text-xs text-slate-500">
              Secures every multi-night reservation with at least 1 night
              paid via Square.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.require_one_night_deposit}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                require_one_night_deposit: e.target.checked,
              }))
            }
            className="h-5 w-5 accent-amber-600"
          />
        </label>

        <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Allow &ldquo;Pay Full Stay Now&rdquo; Option on Multi-Night
              Checkout
            </p>
            <p className="text-xs text-slate-500">
              Lets guests choose between paying the 1-night deposit or
              settling 100% upfront.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.allow_full_payment_at_checkout}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                allow_full_payment_at_checkout: e.target.checked,
              }))
            }
            className="h-5 w-5 accent-amber-600"
          />
        </label>

        <label className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer">
          <div>
            <p className="text-sm font-bold text-slate-900">
              Allow Yesterday Check-In Grace
            </p>
            <p className="text-xs text-slate-500">
              Lets guests book a check-in dated yesterday (UTC) — covers
              late-night local bookings after UTC midnight. Turn off to
              require check-in today or later.
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.allow_yesterday_checkin_grace}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                allow_yesterday_checkin_grace: e.target.checked,
              }))
            }
            className="h-5 w-5 accent-amber-600"
          />
        </label>
      </div>
    </section>
  );
}
