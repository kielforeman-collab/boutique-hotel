"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import type { useGiftVouchers } from "./useGiftVouchers";

export default function VouchersTab({
  vouchers,
  currency,
  isPending,
}: {
  vouchers: ReturnType<typeof useGiftVouchers>;
  currency: string;
  isPending: boolean;
}) {
  const {
    giftVouchers,
    voucherAmountDollars,
    setVoucherAmountDollars,
    voucherRecipientName,
    setVoucherRecipientName,
    voucherRecipientEmail,
    setVoucherRecipientEmail,
    voucherMessage,
    setVoucherMessage,
    handleIssueVoucher,
    handleVoidVoucher,
  } = vouchers;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleIssueVoucher}
        className="lg:col-span-5 rounded-md bg-surface-container-lowest border border-outline-variant p-6 space-y-4 h-fit"
      >
        <div>
          <p className="font-label text-[10px] uppercase text-secondary">
            Complimentary / VIP Certificate
          </p>
          <h2 className="font-headline text-title-lg text-on-surface">
            Issue Gift Voucher
          </h2>
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Voucher Amount ({currency})
          </label>
          <input
            type="number"
            min={25}
            max={5000}
            step="1"
            required
            value={voucherAmountDollars}
            onChange={(e) => setVoucherAmountDollars(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Recipient Name
          </label>
          <input
            type="text"
            required
            minLength={2}
            value={voucherRecipientName}
            onChange={(e) => setVoucherRecipientName(e.target.value)}
            placeholder="VIP Guest Name"
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Recipient Email
          </label>
          <input
            type="email"
            required
            value={voucherRecipientEmail}
            onChange={(e) => setVoucherRecipientEmail(e.target.value)}
            placeholder="vip@example.ca"
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Personal Note (Optional)
          </label>
          <textarea
            rows={2}
            maxLength={500}
            value={voucherMessage}
            onChange={(e) => setVoucherMessage(e.target.value)}
            placeholder="Compliments of Pender & Silk..."
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface"
          />
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full rounded-full bg-primary hover:bg-primary-container text-on-primary py-2.5 px-5 font-body text-label-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Issue &amp; Email Voucher
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {giftVouchers.length === 0 ? (
          <div className="rounded-md bg-surface-container-lowest border border-outline-variant p-10 text-center font-body text-body-sm text-on-surface-variant">
            No gift vouchers issued yet. Guests can purchase digital
            certificates at <code className="font-mono">/gift-cards</code>,
            or issue a complimentary VIP voucher on the left.
          </div>
        ) : (
          giftVouchers.map((v) => (
            <div
              key={v.id}
              className="rounded-md bg-surface-container-lowest border border-outline-variant p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-label text-label-md uppercase text-primary bg-surface-container-low border border-outline-variant px-2.5 py-0.5 rounded-sm">
                    {v.code}
                  </span>
                  <span
                    className={`font-label text-[10px] uppercase px-2.5 py-0.5 rounded-full ${
                      v.status === "active"
                        ? "bg-emerald-100 text-emerald-800"
                        : v.status === "redeemed"
                          ? "bg-surface-container text-on-surface-variant"
                          : "bg-error-container text-on-error-container"
                    }`}
                  >
                    {v.status}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface">
                  Remaining:{" "}
                  <strong className="tabular-nums text-primary">
                    {formatCurrency(v.remaining_amount_cents, v.currency)}
                  </strong>{" "}
                  <span className="text-on-surface-variant text-xs">
                    / {formatCurrency(v.initial_amount_cents, v.currency)}
                  </span>
                </p>
                <p className="font-body text-xs text-on-surface-variant">
                  For <strong>{v.recipient_name}</strong> ({v.recipient_email}
                  ) · From {v.purchaser_name}
                </p>
              </div>

              {v.status === "active" && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleVoidVoucher(v.id, v.code)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-error/40 bg-error-container/40 hover:bg-error-container px-3.5 py-1.5 font-label text-[10px] uppercase text-on-error-container transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Void
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
