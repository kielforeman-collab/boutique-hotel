"use client";

import type { PublicHotelSettings } from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";

export default function MethodsTab({
  settings,
  setSettings,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
}) {
  return (
    <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-4">
      <h2 className="text-lg font-bold text-slate-900">
        Enabled Square Payment Methods
      </h2>
      <p className="text-xs text-slate-500">
        Toggle which Square checkout surfaces and digital wallets are
        offered to guests.
      </p>

      {[
        {
          key: "enable_web_payments_sdk" as const,
          title: "Embedded Web Payments SDK (On-Site Card Form)",
          desc: "Keep guests on LuxeStay's luxury checkout page with Square's PCI-compliant card iframes and 3DS.",
        },
        {
          key: "enable_apple_pay" as const,
          title: "Apple Pay (Express Wallet)",
          desc: "Displayed automatically on supported Safari/Apple devices (requires domain verification in production).",
        },
        {
          key: "enable_google_pay" as const,
          title: "Google Pay (Express Wallet)",
          desc: "Displayed automatically on supported Chrome/Android browsers.",
        },
        {
          key: "enable_hosted_checkout" as const,
          title: "Square Hosted Checkout (Payment Links)",
          desc: "Allow guests to check out on Square's official hosted checkout page.",
        },
        {
          key: "enable_guest_balance_links" as const,
          title: "Self-Service Remaining Balance Payment Links (/profile)",
          desc: "Let guests settle remaining balances after a 1-night deposit directly from their My Stays dashboard.",
        },
      ].map((opt) => (
        <label
          key={opt.key}
          className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 border border-slate-200 cursor-pointer"
        >
          <div>
            <p className="text-sm font-bold text-slate-900">{opt.title}</p>
            <p className="text-xs text-slate-500">{opt.desc}</p>
          </div>
          <input
            type="checkbox"
            checked={settings[opt.key]}
            onChange={(e) =>
              setSettings((p) => ({ ...p, [opt.key]: e.target.checked }))
            }
            className="h-5 w-5 accent-amber-600"
          />
        </label>
      ))}
    </section>
  );
}
