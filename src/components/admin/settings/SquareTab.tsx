"use client";

import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Webhook,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  PublicHotelSettings,
  SecretHints,
} from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";
import type { useVaultSecrets } from "./useVaultSecrets";

export default function SquareTab({
  settings,
  setSettings,
  secretHints,
  computedWebhookEndpoint,
  vault,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
  secretHints: SecretHints;
  computedWebhookEndpoint: string;
  vault: ReturnType<typeof useVaultSecrets>;
}) {
  const {
    sandboxToken,
    setSandboxToken,
    sandboxWebhookKey,
    setSandboxWebhookKey,
    prodToken,
    setProdToken,
    prodWebhookKey,
    setProdWebhookKey,
    savingSecrets,
    testingEnv,
    locationsByEnv,
    handleSaveVaultSecrets,
    handleTestConnection,
    copyToClipboard,
  } = vault;

  return (
    <div className="space-y-6">
      {/* Active Environment Switch */}
      <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Active Square Environment
            </h2>
            <p className="text-xs text-slate-500">
              Switch between Sandbox testing and Live Production instantly —
              no restart required.
            </p>
          </div>
          <div className="inline-flex p-1 bg-slate-100 rounded-xl">
            {(["sandbox", "production"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  setSettings((p) => ({ ...p, square_environment: mode }))
                }
                className={`px-5 py-2.5 rounded-lg text-xs font-black uppercase tracking-wider transition ${
                  settings.square_environment === mode
                    ? mode === "production"
                      ? "bg-emerald-600 text-white shadow"
                      : "bg-amber-500 text-white shadow"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>

        {/* Webhook Endpoint Helper */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Webhook className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-slate-800">
                Your Square Webhook Endpoint URL
              </p>
              <p className="text-xs font-mono text-slate-600 break-all mt-0.5">
                {computedWebhookEndpoint}
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Register this exact URL in Square Developer Console for{" "}
                <code>payment.updated</code>, <code>refund.updated</code>,
                and <code>dispute.state.updated</code>.
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => copyToClipboard(computedWebhookEndpoint)}
            className="shrink-0 rounded-xl text-xs font-bold"
          >
            <Copy className="h-3.5 w-3.5 mr-1.5" /> Copy URL
          </Button>
        </div>
      </section>

      {/* Sandbox & Production Credential Cards */}
      {(["sandbox", "production"] as const).map((env) => {
        const isProd = env === "production";
        const appIdField = isProd
          ? "square_production_app_id"
          : "square_sandbox_app_id";
        const locIdField = isProd
          ? "square_production_location_id"
          : "square_sandbox_location_id";
        const webhookUrlField = isProd
          ? "square_production_webhook_url"
          : "square_sandbox_webhook_url";
        const tokenHint = isProd
          ? secretHints.production_access_token_last4
          : secretHints.sandbox_access_token_last4;
        const sigHint = isProd
          ? secretHints.production_webhook_signature_key_last4
          : secretHints.sandbox_webhook_signature_key_last4;

        const locs = locationsByEnv[env];

        return (
          <section
            key={env}
            className={`bg-white rounded-3xl p-6 md:p-8 border shadow-sm space-y-5 ${
              settings.square_environment === env
                ? "border-amber-400 ring-1 ring-amber-200"
                : "border-slate-200"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-black uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  {isProd ? "Production Credentials" : "Sandbox Credentials"}
                  {settings.square_environment === env && (
                    <span className="text-[10px] bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full">
                      Active
                    </span>
                  )}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Secret keys are encrypted in Supabase Vault and never sent
                  back to the browser.
                </p>
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={testingEnv === env}
                onClick={() => handleTestConnection(env)}
                className="rounded-xl text-xs font-bold"
              >
                {testingEnv === env ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                )}
                Test Connection & Load Locations
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Application ID
                </label>
                <input
                  type="text"
                  value={settings[appIdField]}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      [appIdField]: e.target.value,
                    }))
                  }
                  placeholder={
                    isProd ? "sq0idp-..." : "sandbox-sq0idb-..."
                  }
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Access Token (Vault Encrypted)</span>
                  {tokenHint && (
                    <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Saved {tokenHint}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={isProd ? prodToken : sandboxToken}
                  onChange={(e) =>
                    isProd
                      ? setProdToken(e.target.value)
                      : setSandboxToken(e.target.value)
                  }
                  placeholder={
                    tokenHint
                      ? "Leave blank to keep saved token, or paste new token"
                      : "EAAAl..."
                  }
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Location ID
                </label>
                {locs.length > 0 ? (
                  <select
                    value={settings[locIdField]}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        [locIdField]: e.target.value,
                      }))
                    }
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold focus:ring-2 focus:ring-amber-500 outline-none"
                  >
                    <option value="">Select a Square Location...</option>
                    {locs.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name} ({loc.currency} • {loc.country}) —{" "}
                        {loc.id}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={settings[locIdField]}
                    onChange={(e) =>
                      setSettings((p) => ({
                        ...p,
                        [locIdField]: e.target.value,
                      }))
                    }
                    placeholder="Click 'Test Connection' or paste Location ID"
                    className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Webhook Signature Key (Vault Encrypted)</span>
                  {sigHint && (
                    <span className="text-[10px] font-bold text-emerald-700 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" /> Saved {sigHint}
                    </span>
                  )}
                </label>
                <input
                  type="password"
                  value={isProd ? prodWebhookKey : sandboxWebhookKey}
                  onChange={(e) =>
                    isProd
                      ? setProdWebhookKey(e.target.value)
                      : setSandboxWebhookKey(e.target.value)
                  }
                  placeholder={
                    sigHint
                      ? "Leave blank to keep saved key, or paste new key"
                      : "Square subscription Signature Key"
                  }
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="text-xs font-bold text-slate-700">
                  Registered Webhook URL Override (Optional)
                </label>
                <input
                  type="url"
                  value={settings[webhookUrlField]}
                  onChange={(e) =>
                    setSettings((p) => ({
                      ...p,
                      [webhookUrlField]: e.target.value,
                    }))
                  }
                  placeholder={`Leave empty to use ${computedWebhookEndpoint}`}
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono focus:ring-2 focus:ring-amber-500 outline-none"
                />
              </div>
            </div>
          </section>
        );
      })}

      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900 text-white rounded-3xl p-6">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0" />
          <p className="text-xs text-slate-300">
            Save newly pasted Access Tokens / Webhook Signature Keys to
            Supabase Vault, then click{" "}
            <strong className="text-white">Save Settings</strong> above for
            App IDs & Location IDs.
          </p>
        </div>
        <Button
          type="button"
          onClick={handleSaveVaultSecrets}
          disabled={savingSecrets}
          className="bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl px-6 py-5"
        >
          {savingSecrets ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <KeyRound className="h-4 w-4 mr-2" />
          )}
          Save Secrets to Vault
        </Button>
      </div>
    </div>
  );
}
