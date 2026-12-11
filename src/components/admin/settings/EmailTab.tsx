"use client";

import { KeyRound, Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  PublicHotelSettings,
  SecretHints,
} from "@/lib/types/payments";
import type { SetSettings } from "./settingsTypes";
import type { useTestEmail } from "./useTestEmail";
import type { useVaultSecrets } from "./useVaultSecrets";

export default function EmailTab({
  settings,
  setSettings,
  secretHints,
  vault,
  email,
}: {
  settings: PublicHotelSettings;
  setSettings: SetSettings;
  secretHints: SecretHints;
  vault: ReturnType<typeof useVaultSecrets>;
  email: ReturnType<typeof useTestEmail>;
}) {
  const {
    resendApiKey,
    setResendApiKey,
    savingSecrets,
    handleSaveResendSecret,
  } = vault;
  const {
    testEmailRecipient,
    setTestEmailRecipient,
    sendingTestEmail,
    handleSendTestEmail,
  } = email;

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 space-y-6 shadow-sm">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Transactional Email Delivery
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Automatically send branded reservation confirmations,
            cancellation receipts, and pre-arrival concierge notes. Works
            zero-config in Outbox mode, or connect Resend via Vault.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Delivery Mode
            </label>
            <select
              value={settings.email_provider}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  email_provider:
                    e.target.value === "resend" ? "resend" : "outbox_only",
                }))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="outbox_only">
                Local Audit Outbox Only (No external provider)
              </option>
              <option value="resend">Resend API (Live Email Delivery)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Sender Name
            </label>
            <input
              type="text"
              value={settings.email_from_name}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  email_from_name: e.target.value,
                }))
              }
              placeholder="Pender & Silk"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Sender Email Address (Verified domain in Resend)
            </label>
            <input
              type="email"
              value={settings.email_from_address}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  email_from_address: e.target.value,
                }))
              }
              placeholder="concierge@penderandsilk.ca"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-medium outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Booking Confirmation Emails
              </p>
              <p className="text-[11px] text-slate-500">
                Auto-send upon Square payment completion.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.email_send_confirmations}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  email_send_confirmations: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-slate-900"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Cancellation &amp; Refund Receipts
              </p>
              <p className="text-[11px] text-slate-500">
                Auto-send itemized refund summary upon cancellation.
              </p>
            </div>
            <input
              type="checkbox"
              checked={settings.email_send_cancellations}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  email_send_cancellations: e.target.checked,
                }))
              }
              className="h-4 w-4 accent-slate-900"
            />
          </label>
        </div>

        <div className="pt-4 border-t border-slate-200 space-y-4">
          <div>
            <h3 className="text-sm font-black text-slate-900">
              Automated Cleaner Turnover Alerts
            </h3>
            <p className="text-xs text-slate-500">
              Automatically email housekeeping staff when suites check out,
              are flagged Dirty, or for the daily morning turnover digest.
              Include a one-tap mobile link to mark suites Ready for
              Inspection.
            </p>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Housekeeping / Cleaner Email Recipients (comma-separated)
            </label>
            <input
              type="text"
              value={settings.housekeeping_notify_emails}
              onChange={(e) =>
                setSettings((p) => ({
                  ...p,
                  housekeeping_notify_emails: e.target.value,
                }))
              }
              placeholder="housekeeping@penderandsilk.ca, cleaner2@penderandsilk.ca"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Auto-Notify Cleaner on Checkout
                </p>
                <p className="text-[11px] text-slate-500">
                  Immediately alert cleaner(s) when a guest checks out and
                  the suite is marked Dirty.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.housekeeping_notify_on_checkout}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    housekeeping_notify_on_checkout: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-slate-900"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Daily Morning Turnover Digest
                </p>
                <p className="text-[11px] text-slate-500">
                  Scheduled daily summary of dirty suites, departures, and
                  same-day turnarounds.
                </p>
              </div>
              <input
                type="checkbox"
                checked={settings.housekeeping_daily_digest_enabled}
                onChange={(e) =>
                  setSettings((p) => ({
                    ...p,
                    housekeeping_daily_digest_enabled: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-slate-900"
              />
            </label>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 space-y-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-black text-slate-900">
              Resend API Key (Encrypted in Vault)
            </h3>
            <p className="text-xs text-slate-500">
              Write-only secret storage. Remember to click &ldquo;Save
              Settings&rdquo; above after changing delivery mode or sender.
            </p>
          </div>
          {secretHints.resend_api_key_last4 && (
            <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full">
              Saved ({secretHints.resend_api_key_last4})
            </span>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="password"
            value={resendApiKey}
            onChange={(e) => setResendApiKey(e.target.value)}
            placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxx"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono outline-none focus:ring-2 focus:ring-amber-500"
          />
          <Button
            type="button"
            disabled={savingSecrets}
            onClick={handleSaveResendSecret}
            className="bg-slate-950 hover:bg-amber-600 text-white rounded-xl px-6 py-5 font-bold text-xs uppercase tracking-wider"
          >
            {savingSecrets ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <KeyRound className="h-4 w-4 mr-1.5" />
            )}
            Save API Key
          </Button>
        </div>

        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
          <input
            type="email"
            value={testEmailRecipient}
            onChange={(e) => setTestEmailRecipient(e.target.value)}
            placeholder="recipient@example.com"
            className="flex-1 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
          />
          <Button
            type="button"
            variant="outline"
            disabled={sendingTestEmail}
            onClick={handleSendTestEmail}
            className="rounded-xl px-5 py-5 font-bold text-xs uppercase tracking-wider"
          >
            {sendingTestEmail ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
            ) : (
              <Send className="h-4 w-4 mr-1.5" />
            )}
            Send Test Email
          </Button>
        </div>
      </section>
    </div>
  );
}
