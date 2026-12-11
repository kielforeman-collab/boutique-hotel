"use client";

import { Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicHotelSettings } from "@/lib/types/payments";

export default function SettingsHeader({
  settings,
  savingSettings,
  handleSavePublicSettings,
}: {
  settings: PublicHotelSettings;
  savingSettings: boolean;
  handleSavePublicSettings: () => Promise<void>;
}) {
  return (
    <>
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            Platform & Square Settings
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Configure Square keys (encrypted in Supabase Vault), Canadian
            inclusive taxes & fees, and booking policies — zero env vars needed.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span
            className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider border ${
              settings.square_environment === "production"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : "bg-amber-50 text-amber-800 border-amber-200"
            }`}
          >
            {settings.square_environment === "production"
              ? "Live Production"
              : "Sandbox Mode"}
          </span>
          <Button
            onClick={handleSavePublicSettings}
            disabled={savingSettings}
            className="bg-slate-950 hover:bg-amber-600 text-white rounded-xl px-6 py-5 font-bold text-xs uppercase tracking-wider flex items-center gap-2"
          >
            {savingSettings ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </Button>
        </div>
      </div>
    </>
  );
}
