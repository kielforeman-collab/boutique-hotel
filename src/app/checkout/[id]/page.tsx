/** @format */
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  Loader2,
  Calendar,
  ShieldCheck,
  CreditCard,
  ExternalLink,
  CheckCircle,
  AlertTriangle,
  Lock,
  Sparkles,
  LogIn,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import SquarePaymentForm from "@/components/checkout/SquarePaymentForm";
import AvailabilityDatePicker from "@/components/rooms/AvailabilityDatePicker";
import { formatShortDisplayDate } from "@/lib/services/searchUtils";
import { formatCurrency } from "@/lib/utils";
import type {
  ActiveSquarePublicConfig,
  PaymentPlan,
  StayPricingBreakdown,
} from "@/lib/types/payments";

interface RoomSnapshot {
  id: string;
  name: string;
  image_url: string;
  price_per_night: number;
  category?: string;
  min_nights?: number;
  max_nights?: number;
}

interface AvailabilityResponse {
  room: RoomSnapshot;
  available: boolean;
  dateError: string | null;
  blockedRanges: Array<{ checkIn: string; checkOut: string }>;
  pricing: StayPricingBreakdown;
  policy: {
    currency: string;
    timezone: string;
    checkinHour: number;
    checkoutHour: number;
    freeCancellationHours: number;
    requireOneNightDeposit: boolean;
    allowFullPaymentAtCheckout: boolean;
  };
  square: ActiveSquarePublicConfig;
}

function formatHour(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${period}`;
}

function CheckoutPageContent() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const roomId = params.id as string;

  const [checkIn, setCheckIn] = useState(
    searchParams.get("checkIn") || searchParams.get("checkin") || ""
  );
  const [checkOut, setCheckOut] = useState(
    searchParams.get("checkOut") || searchParams.get("checkout") || ""
  );
  const bookingSourceCode = searchParams.get("source")?.trim() || undefined;
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>("deposit");
  const [paymentMode, setPaymentMode] = useState<"embedded" | "hosted">(
    "embedded"
  );

  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [redirectingHosted, setRedirectingHosted] = useState(false);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        setUser(
          json?.user
            ? { id: json.user.id, email: json.user.email ?? undefined }
            : null
        );
      })
      .catch(() => setUser(null))
      .finally(() => setAuthChecked(true));
  }, []);

  useEffect(() => {
    if (!roomId) return;
    let active = true;

    async function fetchAvailabilityAndPricing() {
      setRefreshing(true);
      try {
        const qs = new URLSearchParams();
        if (checkIn) qs.set("checkIn", checkIn);
        if (checkOut) qs.set("checkOut", checkOut);
        qs.set("paymentPlan", paymentPlan);

        const res = await fetch(
          `/api/rooms/${roomId}/availability?${qs.toString()}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if (res.status === 404 && active) {
            setData(null);
          }
          return;
        }

        const json = (await res.json()) as AvailabilityResponse;
        if (!active) return;
        setData(json);

        // Auto-select hosted mode if embedded Web Payments SDK is disabled in /admin/settings
        if (!json.square.enableWebPaymentsSdk && json.square.enableHostedCheckout) {
          setPaymentMode("hosted");
        }
      } catch {
        if (active) {
          toast.error("Unable to verify suite pricing and availability.");
        }
      } finally {
        if (active) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    fetchAvailabilityAndPricing();
    return () => {
      active = false;
    };
  }, [roomId, checkIn, checkOut, paymentPlan]);

  const datesSelected = Boolean(checkIn && checkOut);
  const canPay =
    Boolean(user) &&
    datesSelected &&
    Boolean(data?.available) &&
    !data?.dateError &&
    Boolean(data?.square.isConfigured) &&
    !refreshing;

  const loginReturnHref = useMemo(() => {
    const nextUrl = new URLSearchParams();
    if (checkIn) nextUrl.set("checkIn", checkIn);
    if (checkOut) nextUrl.set("checkOut", checkOut);
    const qs = nextUrl.toString();
    const target = `/checkout/${roomId}${qs ? `?${qs}` : ""}`;
    return `/login?next=${encodeURIComponent(target)}`;
  }, [roomId, checkIn, checkOut]);

  const handleHostedCheckout = async () => {
    if (!canPay || !data) {
      toast.warning("Please select available check-in and check-out dates first.");
      return;
    }

    try {
      setRedirectingHosted(true);
      const res = await fetch("/api/payments/square/checkout-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: data.room.id,
          checkIn,
          checkOut,
          paymentPlan: data.pricing.paymentPlan,
          bookingSourceCode,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Could not create Square Checkout link.");
      }

      window.location.href = json.url;
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Square Hosted Checkout failed."
      );
      setRedirectingHosted(false);
    }
  };

  if (loading) return <LoadingState />;
  if (!data?.room) return <ErrorState />;

  const { room, pricing, policy, square } = data;
  const currency = pricing.currency || "CAD";
  const isMultiNight = datesSelected && pricing.nights > 1;

  return (
    <main className="min-h-screen bg-surface pt-28 pb-20 text-on-surface">
      <div className="max-w-6xl mx-auto px-4 md:px-8">
        {/* Navigation Breadcrumb */}
        <div className="flex items-center gap-2 font-label text-label-sm uppercase text-on-surface-variant mb-8">
          <Link href="/rooms" className="hover:text-secondary transition-colors">
            Suites
          </Link>
          <ChevronRight size={12} />
          <Link
            href={`/rooms/${room.id}`}
            className="hover:text-secondary transition-colors"
          >
            {room.name}
          </Link>
          <ChevronRight size={12} />
          <span className="text-primary">Checkout</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Side: Stay Dates, Payment Plan & Square Checkout */}
          <div className="lg:col-span-8 space-y-6">
            {/* 1. Stay Details */}
            <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="bg-secondary-container p-2 rounded-sm text-secondary">
                    <Calendar size={18} />
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      Stay Dates
                    </h2>
                    <p className="font-label text-[10px] uppercase text-on-surface-variant">
                      Check-in {formatHour(policy.checkinHour)} · Check-out{" "}
                      {formatHour(policy.checkoutHour)} ({policy.timezone})
                    </p>
                  </div>
                </div>
                {datesSelected && !refreshing && (
                  <span
                    className={`font-label text-[10px] uppercase px-3 py-1 rounded-full border ${
                      data.available && !data.dateError
                        ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                        : "bg-error-container text-on-error-container border-error/30"
                    }`}
                  >
                    {data.available && !data.dateError
                      ? "Available"
                      : "Unavailable"}
                  </span>
                )}
              </div>

              {/* Selected Dates Summary Tiles */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-sm bg-surface-container-low border border-outline-variant px-4 py-3">
                  <p className="font-label text-[10px] uppercase text-on-surface-variant">
                    Check-In
                  </p>
                  <p className="font-body text-title-md text-primary mt-0.5 tabular-nums">
                    {checkIn ? formatShortDisplayDate(checkIn) : "Select date"}
                  </p>
                </div>
                <div className="rounded-sm bg-surface-container-low border border-outline-variant px-4 py-3">
                  <p className="font-label text-[10px] uppercase text-on-surface-variant">
                    Check-Out
                  </p>
                  <p className="font-body text-title-md text-primary mt-0.5 tabular-nums">
                    {checkOut
                      ? formatShortDisplayDate(checkOut)
                      : "Select date"}
                  </p>
                </div>
              </div>

              {/* Visual 2-Month Blocked-Date Calendar Picker */}
              <div className="rounded-md border border-outline-variant bg-surface-bright p-4 md:p-5">
                <AvailabilityDatePicker
                  checkIn={checkIn}
                  checkOut={checkOut}
                  onChange={({ checkIn: nextIn, checkOut: nextOut }) => {
                    setCheckIn(nextIn);
                    setCheckOut(nextOut);
                  }}
                  blockedRanges={data.blockedRanges}
                  nightlyRate={room.price_per_night}
                  currency={currency}
                  minNights={room.min_nights ?? 1}
                  maxNights={room.max_nights ?? 60}
                  monthsToShow={2}
                />
              </div>

              {data.dateError && (
                <div className="flex items-center gap-3 rounded-sm bg-error-container border border-error/30 p-3.5 font-body text-body-sm text-on-error-container">
                  <AlertTriangle className="h-4 w-4 text-error shrink-0" />
                  <span>{data.dateError}</span>
                </div>
              )}
            </section>

            {/* 2. Deposit vs Full Stay Choice (shown for multi-night stays) */}
            {isMultiNight &&
              policy.requireOneNightDeposit &&
              policy.allowFullPaymentAtCheckout && (
                <section className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="bg-emerald-100 p-2 rounded-xl text-emerald-700">
                      <Sparkles size={20} />
                    </div>
                    <div>
                      <h2 className="text-xl font-bold tracking-tight">
                        Payment Schedule
                      </h2>
                      <p className="text-xs text-slate-400">
                        A 1-night deposit secures your suite. Settle any remaining
                        balance online anytime or upon arrival.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setPaymentPlan("deposit")}
                      className={`text-left p-5 rounded-2xl border-2 transition-all ${
                        paymentPlan === "deposit"
                          ? "border-amber-500 bg-amber-50/40 shadow-sm"
                          : "border-slate-100 bg-slate-50/50 hover:border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-slate-900">
                          Pay 1-Night Deposit Now
                        </span>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Default
                        </span>
                      </div>
                      <p className="text-2xl font-black text-slate-950">
                        {formatCurrency(pricing.depositCents, currency)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Remaining{" "}
                        {formatCurrency(
                          Math.max(0, pricing.totalCents - pricing.depositCents),
                          currency
                        )}{" "}
                        due at property or via Square link.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPaymentPlan("full")}
                      className={`text-left p-5 rounded-2xl border-2 transition-all ${
                        paymentPlan === "full"
                          ? "border-amber-500 bg-amber-50/40 shadow-sm"
                          : "border-slate-100 bg-slate-50/50 hover:border-slate-200"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-slate-900">
                          Pay Full Stay Now
                        </span>
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          {pricing.nights} Nights
                        </span>
                      </div>
                      <p className="text-2xl font-black text-slate-950">
                        {formatCurrency(pricing.totalCents, currency)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        Zero balance remaining at check-in.
                      </p>
                    </button>
                  </div>
                </section>
              )}

            {/* 3. Payment Method Section */}
            <section className="bg-white rounded-3xl p-8 shadow-sm border border-slate-100 overflow-hidden relative">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                  <div className="bg-blue-100 p-2 rounded-xl text-blue-700">
                    <CreditCard size={20} />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold tracking-tight">
                      Secure Square Payment
                    </h2>
                    <p className="text-xs text-slate-400">
                      All amounts billed in {currency} with taxes & fees
                      included.
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-black uppercase tracking-widest bg-slate-100 text-slate-600 px-3 py-1 rounded-full">
                  {currency}
                </span>
              </div>

              {!authChecked ? (
                <div className="py-10 flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-600" />
                  Checking guest session...
                </div>
              ) : !user ? (
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-6 text-center space-y-4">
                  <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center">
                    <LogIn className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Sign in to Complete Your Reservation
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      Your selected stay dates will be preserved automatically so
                      you can manage receipts, balance payments, and
                      cancellations from your guest profile.
                    </p>
                  </div>
                  <Link href={loginReturnHref} className="inline-block">
                    <Button className="bg-slate-950 hover:bg-amber-600 text-white rounded-xl px-8 py-6 font-black text-xs uppercase tracking-widest">
                      Continue to Sign In
                    </Button>
                  </Link>
                </div>
              ) : !square.isConfigured ? (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-6 text-amber-900 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <AlertTriangle className="h-4 w-4 text-amber-600" />
                    Square Payments Not Yet Configured
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    An administrator needs to enter the Square Application ID,
                    Access Token, and Location in{" "}
                    <Link
                      href="/admin/settings"
                      className="underline font-bold"
                    >
                      /admin/settings
                    </Link>{" "}
                    before live or sandbox payments can be accepted.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Embedded vs Hosted Toggle */}
                  {square.enableWebPaymentsSdk && square.enableHostedCheckout && (
                    <div className="grid grid-cols-2 gap-3 p-1.5 bg-slate-100 rounded-2xl">
                      <button
                        type="button"
                        onClick={() => setPaymentMode("embedded")}
                        className={`py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                          paymentMode === "embedded"
                            ? "bg-white text-slate-950 shadow-sm"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Card / Apple & Google Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMode("hosted")}
                        className={`py-3 px-4 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                          paymentMode === "hosted"
                            ? "bg-white text-slate-950 shadow-sm"
                            : "text-slate-500 hover:text-slate-800"
                        }`}
                      >
                        Square Hosted Checkout
                      </button>
                    </div>
                  )}

                  {!datesSelected && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs font-semibold text-slate-500 flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-amber-600 shrink-0" />
                      Select your check-in and check-out dates above to unlock
                      payment.
                    </div>
                  )}

                  {paymentMode === "embedded" && square.enableWebPaymentsSdk ? (
                    <SquarePaymentForm
                      environment={square.environment}
                      appId={square.appId}
                      locationId={square.locationId}
                      currency={currency}
                      amountCents={pricing.chargeNowCents}
                      roomId={room.id}
                      roomName={room.name}
                      checkIn={checkIn}
                      checkOut={checkOut}
                      paymentPlan={pricing.paymentPlan}
                      bookingSourceCode={bookingSourceCode}
                      buyerEmail={user.email}
                      enableApplePay={square.enableApplePay}
                      enableGooglePay={square.enableGooglePay}
                      disabled={!canPay}
                      onSuccess={({ bookingId }) => {
                        toast.success(
                          "Reservation confirmed! Redirecting to your receipt..."
                        );
                        router.push(
                          `/checkout/confirmation?bookingId=${bookingId}`
                        );
                      }}
                      onError={(message) => {
                        toast.error(message);
                      }}
                    />
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 text-sm text-slate-600 space-y-2">
                        <p className="font-bold text-slate-900">
                          Redirect to Square Secure Checkout
                        </p>
                        <p className="text-xs leading-relaxed">
                          You will be redirected to Square&apos;s official hosted
                          checkout page to pay{" "}
                          <span className="font-bold text-slate-900">
                            {formatCurrency(pricing.chargeNowCents, currency)}
                          </span>{" "}
                          using Card, Apple Pay, or Google Pay, then returned
                          automatically to your LuxeStay confirmation page.
                        </p>
                      </div>
                      <Button
                        type="button"
                        onClick={handleHostedCheckout}
                        disabled={!canPay || redirectingHosted}
                        className="w-full bg-slate-950 hover:bg-amber-600 text-white py-7 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-2"
                      >
                        {redirectingHosted ? (
                          <>
                            <Loader2 className="h-4 w-4 animate-spin" />
                            Opening Square Checkout...
                          </>
                        ) : (
                          <>
                            <Lock className="h-4 w-4" />
                            Continue to Square —{" "}
                            {formatCurrency(pricing.chargeNowCents, currency)}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-6 flex gap-3 text-xs text-slate-500 bg-slate-50/70 p-4 rounded-xl border border-slate-100">
                <ShieldCheck
                  size={18}
                  className="text-emerald-500 shrink-0 mt-0.5"
                />
                <p>
                  <strong>
                    Free Cancellation up to {policy.freeCancellationHours}h
                    before check-in:
                  </strong>{" "}
                  Full automatic refund to your original Square payment method.
                  Cancellations inside {policy.freeCancellationHours}h retain
                  the 1-night deposit and refund any pre-paid excess nights.
                </p>
              </div>
            </section>
          </div>

          {/* Right Side: Itemized CAD Order Summary */}
          <div className="lg:col-span-4">
            <div className="bg-white rounded-[2.5rem] shadow-xl shadow-slate-200/50 border border-slate-100 overflow-hidden sticky top-28">
              <div className="relative h-48 w-full">
                <Image
                  src={room.image_url}
                  alt={room.name}
                  fill
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/65 to-transparent" />
                <div className="absolute bottom-4 left-6 text-white">
                  <p className="text-[10px] font-black uppercase tracking-widest text-amber-400 mb-1">
                    {room.category || "Luxury Suite"}
                  </p>
                  <h3 className="text-xl font-bold font-serif">{room.name}</h3>
                </div>
              </div>

              <div className="p-8 space-y-6">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400 font-medium">
                    Nightly Rate (Incl. Taxes)
                  </span>
                  <span className="font-bold">
                    {formatCurrency(pricing.nightlyRateCents, currency)}
                  </span>
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-400 font-medium">Duration</span>
                  <span className="font-bold">
                    {datesSelected
                      ? `${pricing.nights} ${pricing.nights === 1 ? "Night" : "Nights"}`
                      : "Select dates"}
                  </span>
                </div>

                {/* Itemized Inclusive Tax & Fee Line Items */}
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                    Price Breakdown (Taxes & Fees Included)
                  </p>
                  {pricing.stayLineItems.map((line) => (
                    <div
                      key={line.id}
                      className="flex justify-between items-center text-xs"
                    >
                      <span className="text-slate-500">
                        {line.name}
                        {line.rate !== undefined
                          ? ` (${Number((line.rate * 100).toFixed(3))}%)`
                          : ""}
                      </span>
                      <span className="font-semibold text-slate-800">
                        {formatCurrency(line.amountCents, currency)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="h-[1px] bg-slate-100 w-full" />

                <div className="space-y-2">
                  <div className="flex justify-between items-baseline">
                    <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                      Stay Total ({currency})
                    </span>
                    <span className="text-xl font-black text-slate-900">
                      {formatCurrency(pricing.totalCents, currency)}
                    </span>
                  </div>

                  <div className="rounded-2xl bg-amber-50/70 border border-amber-200/70 p-4 space-y-1.5">
                    <div className="flex justify-between items-baseline">
                      <span className="text-[10px] font-black uppercase tracking-widest text-amber-800">
                        Due Today (
                        {pricing.paymentPlan === "full"
                          ? "Full Stay"
                          : "1-Night Deposit"}
                        )
                      </span>
                      <span className="text-2xl font-black text-slate-950">
                        {formatCurrency(pricing.chargeNowCents, currency)}
                      </span>
                    </div>
                    {pricing.remainingBalanceCents > 0 && (
                      <div className="flex justify-between items-center text-xs text-amber-900/80 pt-1 border-t border-amber-200/50">
                        <span>Remaining Balance</span>
                        <span className="font-bold">
                          {formatCurrency(
                            pricing.remainingBalanceCents,
                            currency
                          )}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-emerald-600 tracking-tighter">
                    <CheckCircle size={14} /> Free cancellation until{" "}
                    {policy.freeCancellationHours}h before check-in
                  </div>
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase text-slate-400 tracking-tighter">
                    <ShieldCheck size={14} /> Official Square Receipt Emailed
                    Instantly
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <CheckoutPageContent />
    </Suspense>
  );
}

function ChevronRight({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function LoadingState() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-4">
      <Loader2 className="animate-spin text-amber-600 h-10 w-10" />
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
        Loading Suite Checkout...
      </p>
    </div>
  );
}

function ErrorState() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-6">
      <h2 className="text-2xl font-black uppercase tracking-tight">
        Suite Not Found
      </h2>
      <Link
        href="/rooms"
        className="bg-slate-950 text-white px-8 py-4 rounded-xl font-bold text-xs uppercase tracking-widest"
      >
        Return to Gallery
      </Link>
    </div>
  );
}