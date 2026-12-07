"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  AlertCircle,
  ArrowRight,
  Calendar,
  CreditCard,
} from "lucide-react";
import { syncBookingPaymentStatus } from "@/lib/services/bookingAction";
import { formatCurrency } from "@/lib/utils";
import type {
  BookingPaymentRecord,
  PricingLineItem,
} from "@/lib/types/payments";

interface ConfirmationBooking {
  id: string;
  check_in: string;
  check_out: string;
  status: string;
  payment_status: string;
  currency: string;
  nights: number;
  amount_total_cents: number;
  amount_paid_cents: number;
  pricing_breakdown: PricingLineItem[];
  rooms?: {
    name?: string;
    category?: string;
    image_url?: string;
  } | null;
}

function ConfirmationContent() {
  const searchParams = useSearchParams();
  const bookingId = searchParams.get("bookingId");

  const [loading, setLoading] = useState(Boolean(bookingId));
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState<string | null>(
    bookingId ? null : "Missing reservation reference."
  );
  const [booking, setBooking] = useState<ConfirmationBooking | null>(null);
  const [payments, setPayments] = useState<BookingPaymentRecord[]>([]);

  useEffect(() => {
    if (!bookingId) {
      return;
    }

    let cancelled = false;
    let attempts = 0;

    async function pollStatus() {
      attempts++;
      const res = await syncBookingPaymentStatus(bookingId!);
      if (cancelled) return;

      if (!res.success || !res.booking) {
        setError(res.error || "Could not load your reservation confirmation.");
        setLoading(false);
        return;
      }

      const b = res.booking as ConfirmationBooking;
      setBooking(b);
      setPayments((res.payments ?? []) as BookingPaymentRecord[]);
      setLoading(false);

      // Keep polling briefly while waiting for Square webhook / hosted checkout settlement
      const isPending =
        b.status === "pending_payment" || b.payment_status === "pending";
      if (isPending && attempts < 8) {
        setPolling(true);
        setTimeout(() => {
          if (!cancelled) void pollStatus();
        }, 2000);
      } else {
        setPolling(false);
      }
    }

    void pollStatus();
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 gap-4 pt-20">
        <Loader2 className="h-10 w-10 animate-spin text-amber-600" />
        <p className="text-xs font-black uppercase tracking-widest text-slate-400">
          Confirming Square Payment...
        </p>
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 px-6 pt-20 text-center gap-5">
        <AlertCircle className="h-12 w-12 text-red-500" />
        <h1 className="text-2xl font-black text-slate-900">
          Reservation Not Found
        </h1>
        <p className="text-sm text-slate-500 max-w-md">{error}</p>
        <Link
          href="/profile"
          className="bg-slate-950 text-white px-8 py-4 rounded-2xl text-xs font-black uppercase tracking-widest"
        >
          Go to My Stays
        </Link>
      </div>
    );
  }

  const currency = booking.currency || "CAD";
  const remainingCents = Math.max(
    0,
    Number(booking.amount_total_cents || 0) -
      Number(booking.amount_paid_cents || 0)
  );
  const completedPayments = payments.filter((p) =>
    ["completed", "partially_refunded", "refunded"].includes(p.status)
  );
  const isConfirmed = booking.status === "confirmed";

  return (
    <main className="min-h-screen bg-surface pt-28 pb-24 px-4">
      <div className="max-w-2xl mx-auto bg-surface-container-lowest rounded-md border border-outline-variant p-8 md:p-10 space-y-8">
        {/* Status Header */}
        <div className="text-center space-y-4">
          <div
            className={`mx-auto h-14 w-14 rounded-full flex items-center justify-center ${
              isConfirmed
                ? "bg-emerald-100 text-emerald-700"
                : "bg-secondary-container text-secondary"
            }`}
          >
            {isConfirmed ? (
              <CheckCircle2 className="h-8 w-8" />
            ) : (
              <Clock className="h-8 w-8 animate-pulse" />
            )}
          </div>
          <div>
            <p className="font-label text-label-sm uppercase text-secondary tabular-nums">
              REF: {booking.id.slice(0, 8).toUpperCase()}
            </p>
            <h1 className="font-headline text-display-md-mobile text-on-surface mt-1">
              {isConfirmed
                ? "Reservation Confirmed"
                : polling
                  ? "Finalizing Your Payment..."
                  : "Payment Pending"}
            </h1>
            <p className="text-sm text-slate-500 mt-2">
              {isConfirmed
                ? "Your Square receipt has been sent to your email and your suite is reserved."
                : "We are waiting for Square to finalize your payment confirmation."}
            </p>
          </div>
        </div>

        {/* Stay Details */}
        <div className="rounded-3xl bg-slate-50 border border-slate-100 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                Suite
              </p>
              <p className="text-lg font-bold text-slate-900">
                {booking.rooms?.name || "Luxury Suite"}
              </p>
            </div>
            <span className="text-[10px] font-black uppercase tracking-wider px-3 py-1.5 rounded-full bg-emerald-500 text-white">
              {booking.payment_status.replace("_", " ")}
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Calendar className="h-4 w-4 text-amber-600" />
            <span>
              {String(booking.check_in).slice(0, 10)} →{" "}
              {String(booking.check_out).slice(0, 10)} ({booking.nights}{" "}
              {booking.nights === 1 ? "night" : "nights"})
            </span>
          </div>

          {/* Itemized Breakdown */}
          {Array.isArray(booking.pricing_breakdown) &&
            booking.pricing_breakdown.length > 0 && (
              <div className="pt-4 border-t border-slate-200/70 space-y-2">
                {booking.pricing_breakdown.map((line) => (
                  <div
                    key={line.id}
                    className="flex justify-between text-xs text-slate-600"
                  >
                    <span>
                      {line.name}
                      {line.rate !== undefined
                        ? ` (${Number((line.rate * 100).toFixed(3))}%)`
                        : ""}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(line.amountCents, currency)}
                    </span>
                  </div>
                ))}
              </div>
            )}

          <div className="pt-4 border-t border-slate-200 space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-500">Stay Total ({currency})</span>
              <span className="font-bold">
                {formatCurrency(booking.amount_total_cents, currency)}
              </span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span className="font-semibold">Amount Paid</span>
              <span className="font-black">
                {formatCurrency(booking.amount_paid_cents, currency)}
              </span>
            </div>
            {remainingCents > 0 && (
              <div className="flex justify-between text-amber-800">
                <span className="font-semibold">Remaining Balance</span>
                <span className="font-black">
                  {formatCurrency(remainingCents, currency)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Square Receipts */}
        {completedPayments.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">
              Square Payment Receipts
            </h2>
            {completedPayments.map((pay) => (
              <div
                key={pay.id}
                className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-white"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="h-5 w-5 text-slate-400" />
                  <div>
                    <p className="text-sm font-bold text-slate-900 capitalize">
                      {pay.kind} Payment —{" "}
                      {formatCurrency(pay.amount_cents, pay.currency)}
                    </p>
                    <p className="text-xs text-slate-500">
                      {pay.card_brand ? `${pay.card_brand} •••• ${pay.card_last_4}` : "Square Payment"}
                    </p>
                  </div>
                </div>
                {pay.receipt_url && (
                  <a
                    href={pay.receipt_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 hover:text-amber-800 bg-amber-50 px-3 py-2 rounded-xl"
                  >
                    View Receipt <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/profile"
            className="flex-1 bg-slate-950 hover:bg-amber-600 text-white py-4 px-6 rounded-2xl font-black text-xs uppercase tracking-widest text-center transition flex items-center justify-center gap-2"
          >
            Manage in My Stays <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/rooms"
            className="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-800 py-4 px-6 rounded-2xl font-black text-xs uppercase tracking-widest text-center transition"
          >
            Explore More Suites
          </Link>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutConfirmationPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
        </div>
      }
    >
      <ConfirmationContent />
    </Suspense>
  );
}
