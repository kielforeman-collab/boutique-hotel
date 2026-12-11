"use client";

import type { PublicHotelSettings } from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";

export default function BrandingTab({
  settings,
  setSettings,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
}) {
  return (
    <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">
          Hotel Branding &amp; Footer Contact Details
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Customize the brand name, English footer tagline, and contact info
          displayed across the site. Click <strong>Save Settings</strong>{" "}
          above to publish immediately.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Hotel Brand Name
          </label>
          <input
            type="text"
            value={settings.hotel_name}
            onChange={(e) =>
              setSettings((p) => ({ ...p, hotel_name: e.target.value }))
            }
            placeholder="Keefer Suites"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Navbar Brand Subtitle
          </label>
          <input
            type="text"
            value={settings.brand_subtitle}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                brand_subtitle: e.target.value,
              }))
            }
            placeholder="East Pender · Vancouver (leave blank to hide)"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Location / Address
          </label>
          <input
            type="text"
            value={settings.contact_address}
            onChange={(e) =>
              setSettings((p) => ({
                ...p,
                contact_address: e.target.value,
              }))
            }
            placeholder="Vancouver, BC, Canada"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Contact Phone
          </label>
          <input
            type="text"
            value={settings.contact_phone}
            onChange={(e) =>
              setSettings((p) => ({ ...p, contact_phone: e.target.value }))
            }
            placeholder="+1 (604) 555-0199"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Concierge Email
          </label>
          <input
            type="email"
            value={settings.contact_email}
            onChange={(e) =>
              setSettings((p) => ({ ...p, contact_email: e.target.value }))
            }
            placeholder="concierge@luxestay.ca"
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>

        <div className="md:col-span-2 space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Footer Brand Tagline
          </label>
          <textarea
            rows={3}
            value={settings.hotel_tagline}
            onChange={(e) =>
              setSettings((p) => ({ ...p, hotel_tagline: e.target.value }))
            }
            placeholder="An intimate boutique sanctuary where timeless luxury meets effortless modern comfort."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>
    </section>
  );
}
