"use client";

import { useState } from "react";
import { CreditCard, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";

interface PayBalanceButtonProps {
  bookingId: string;
  remainingBalanceCents: number;
  currency: string;
}

export default function PayBalanceButton({
  bookingId,
  remainingBalanceCents,
  currency,
}: PayBalanceButtonProps) {
  const [loading, setLoading] = useState(false);

  const handlePayBalance = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/payments/square/balance-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId }),
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Could not create Square payment link.");
      }

      window.location.href = data.url;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not start balance payment."
      );
      setLoading(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePayBalance}
      disabled={loading}
      className="flex items-center gap-2 bg-amber-500 hover:bg-slate-950 text-white px-4 py-2.5 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest shadow-sm disabled:opacity-50"
    >
      {loading ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <CreditCard size={14} />
      )}
      {loading
        ? "Opening Square..."
        : `Pay Balance (${formatCurrency(remainingBalanceCents, currency)})`}
      {!loading && <ExternalLink size={12} />}
    </button>
  );
}
