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
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import SquarePaymentForm from "@/components/checkout/SquarePaymentForm";
import AvailabilityDatePicker from "@/components/rooms/AvailabilityDatePicker";
import { formatShortDisplayDate } from "@/lib/services/searchUtils";
import {
  ARRIVAL_TIME_OPTIONS,
  GuestDetailsSchema,
  validateSuiteOccupancy,
  type GuestDetailsInput,
} from "@/lib/services/guestBookingUtils";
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
  max_adults?: number;
  max_children?: number;
  capacity?: number;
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

  // Guest Details & Special Requests (enables frictionless Guest Checkout without OAuth)
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [adults, setAdults] = useState(
    Math.max(1, Number(searchParams.get("adults") || 2) || 2)
  );
  const [children, setChildren] = useState(
    Math.max(0, Number(searchParams.get("children") || 0) || 0)
  );
  const [estimatedArrivalTime, setEstimatedArrivalTime] = useState<string>(
    ARRIVAL_TIME_OPTIONS[0]
  );
  const [specialRequests, setSpecialRequests] = useState("");

  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [redirectingHosted, setRedirectingHosted] = useState(false);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  useEffect(() => {
    fetch("/api/auth/session", { cache: "no-store" })
      .then((res) => res.json())
      .then((json) => {
        if (json?.user) {
          const email = json.user.email ?? undefined;
          setUser({ id: json.user.id, email });
          if (email) {
            setGuestEmail((prev) => prev || email);
          }
        } else {
          setUser(null);
        }
      })
      .catch(() => setUser(null));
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

  const guestDetailsPayload = useMemo<GuestDetailsInput>(
    () => ({
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      adults,
      children,
      estimatedArrivalTime,
      specialRequests: specialRequests.trim(),
    }),
    [
      guestName,
      guestEmail,
      guestPhone,
      adults,
      children,
      estimatedArrivalTime,
      specialRequests,
    ]
  );

  const guestValidation = useMemo(
    () => GuestDetailsSchema.safeParse(guestDetailsPayload),
    [guestDetailsPayload]
  );

  const occupancyCheck = useMemo(() => {
    if (!data?.room) return { ok: true as const };
    return validateSuiteOccupancy({
      adults,
      children,
      maxAdults: data.room.max_adults ?? data.room.capacity ?? 2,
      maxChildren: data.room.max_children ?? 0,
      capacity: data.room.capacity ?? 2,
    });
  }, [data, adults, children]);

  const datesSelected = Boolean(checkIn && checkOut);
  const canPay =
    datesSelected &&
    guestValidation.success &&
    occupancyCheck.ok &&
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
    if (!datesSelected) {
      toast.warning("Please select available check-in and check-out dates first.");
      return;
    }
    if (!guestValidation.success) {
      toast.warning(
        guestValidation.error.issues[0]?.message ||
          "Please complete your guest contact details first."
      );
      return;
    }
    if (!occupancyCheck.ok) {
      toast.warning(occupancyCheck.error);
      return;
    }
    if (!canPay || !data) {
      toast.warning("Please check your dates and guest details first.");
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
          guestDetails: guestValidation.data,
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

            {/* 2. Guest Details & Special Requests (No Account Required) */}
            <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="bg-secondary-container p-2 rounded-sm text-secondary">
                    <User size={18} />
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      Guest Details &amp; Requests
                    </h2>
                    <p className="font-label text-[10px] uppercase text-on-surface-variant">
                      No account required — confirmation code issued immediately
                    </p>
                  </div>
                </div>

                {!user && (
                  <Link
                    href={loginReturnHref}
                    className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase text-primary hover:text-secondary transition-colors"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Returning guest? Sign in
                  </Link>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-name"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Primary Guest Full Name *
                  </label>
                  <input
                    id="guest-name"
                    type="text"
                    required
                    placeholder="e.g. Claire Tremblay"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-email"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Email Address (for receipt &amp; lookup) *
                  </label>
                  <input
                    id="guest-email"
                    type="email"
                    required
                    placeholder="you@example.ca"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-phone"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Mobile Phone *
                  </label>
                  <input
                    id="guest-phone"
                    type="tel"
                    required
                    placeholder="+1 604 555 0199"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="arrival-time"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Estimated Arrival Time
                  </label>
                  <select
                    id="arrival-time"
                    value={estimatedArrivalTime}
                    onChange={(e) => setEstimatedArrivalTime(e.target.value)}
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                  >
                    {ARRIVAL_TIME_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-adults"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Adults (Max {room.max_adults ?? room.capacity ?? 2})
                  </label>
                  <input
                    id="guest-adults"
                    type="number"
                    min={1}
                    max={room.max_adults ?? room.capacity ?? 2}
                    value={adults}
                    onChange={(e) =>
                      setAdults(Math.max(1, Number(e.target.value) || 1))
                    }
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="guest-children"
                    className="font-label text-[10px] uppercase text-on-surface-variant block"
                  >
                    Children (Max {room.max_children ?? 0})
                  </label>
                  <input
                    id="guest-children"
                    type="number"
                    min={0}
                    max={room.max_children ?? 0}
                    disabled={(room.max_children ?? 0) === 0}
                    value={children}
                    onChange={(e) =>
                      setChildren(Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="special-requests"
                  className="font-label text-[10px] uppercase text-on-surface-variant block"
                >
                  Special Requests (Optional)
                </label>
                <textarea
                  id="special-requests"
                  rows={3}
                  maxLength={600}
                  placeholder="Pillow preferences, dietary notes, anniversary setup, accessibility needs, or YVR transfer inquiry..."
                  value={specialRequests}
                  onChange={(e) => setSpecialRequests(e.target.value)}
                  className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
                />
              </div>

              {!occupancyCheck.ok && (
                <div className="flex items-center gap-2.5 rounded-sm bg-error-container border border-error/30 p-3 text-xs text-on-error-container">
                  <AlertTriangle className="h-4 w-4 text-error shrink-0" />
                  <span>{occupancyCheck.error}</span>
                </div>
              )}
            </section>

            {/* 3. Deposit vs Full Stay Choice (shown for multi-night stays) */}
            {isMultiNight &&
              policy.requireOneNightDeposit &&
              policy.allowFullPaymentAtCheckout && (
                <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant">
                  <div className="flex items-center gap-3 mb-6">
                    <div className="bg-secondary-container p-2 rounded-sm text-secondary">
                      <Sparkles size={18} />
                    </div>
                    <div>
                      <h2 className="font-headline text-headline-md text-on-surface">
                        Payment Schedule
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        A 1-night deposit secures your suite. Settle any remaining
                        balance online anytime or upon arrival.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => setPaymentPlan("deposit")}
                      className={`text-left p-5 rounded-md border-2 transition-all ${
                        paymentPlan === "deposit"
                          ? "border-primary bg-surface-container-low"
                          : "border-outline-variant bg-surface-bright hover:border-primary/60"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-body text-title-md text-on-surface">
                          Pay 1-Night Deposit Now
                        </span>
                        <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-sm bg-secondary-container text-on-secondary-container">
                          Default
                        </span>
                      </div>
                      <p className="font-headline text-headline-md text-primary tabular-nums">
                        {formatCurrency(pricing.depositCents, currency)}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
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
                      className={`text-left p-5 rounded-md border-2 transition-all ${
                        paymentPlan === "full"
                          ? "border-primary bg-surface-container-low"
                          : "border-outline-variant bg-surface-bright hover:border-primary/60"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-body text-title-md text-on-surface">
                          Pay Full Stay Now
                        </span>
                        <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-sm bg-emerald-100 text-emerald-800">
                          {pricing.nights} Nights
                        </span>
                      </div>
                      <p className="font-headline text-headline-md text-primary tabular-nums">
                        {formatCurrency(pricing.totalCents, currency)}
                      </p>
                      <p className="font-body text-body-sm text-on-surface-variant mt-1">
                        Zero balance remaining at check-in.
                      </p>
                    </button>
                  </div>
                </section>
              )}

            {/* 4. Payment Method Section */}
            <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant overflow-hidden relative">
              <div className="flex items-center justify-between gap-3 mb-6">
                <div className="flex items-center gap-3">
                  <div className="bg-on-primary-container p-2 rounded-sm text-primary">
                    <CreditCard size={18} />
                  </div>
                  <div>
                    <h2 className="font-headline text-headline-md text-on-surface">
                      Secure Square Payment
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      All amounts billed in {currency} with taxes &amp; fees
                      included.
                    </p>
                  </div>
                </div>
                <span className="font-label text-label-sm uppercase bg-surface-container-low border border-outline-variant text-primary px-3 py-1 rounded-sm">
                  {currency}
                </span>
              </div>

              {!square.isConfigured ? (
                <div className="rounded-md bg-secondary-container/60 border border-secondary/30 p-5 text-on-secondary-container space-y-2">
                  <div className="flex items-center gap-2 font-body text-title-md">
                    <AlertTriangle className="h-4 w-4 text-secondary" />
                    Square Payments Not Yet Configured
                  </div>
                  <p className="font-body text-body-sm leading-relaxed">
                    An administrator needs to enter the Square Application ID,
                    Access Token, and Location in{" "}
                    <Link
                      href="/admin/settings"
                      className="underline font-semibold"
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
                    <div className="grid grid-cols-2 gap-2 p-1 bg-surface-container-low border border-outline-variant rounded-md">
                      <button
                        type="button"
                        onClick={() => setPaymentMode("embedded")}
                        className={`py-2.5 px-4 rounded-sm font-label text-label-sm uppercase transition-colors ${
                          paymentMode === "embedded"
                            ? "bg-primary text-on-primary"
                            : "text-on-surface-variant hover:text-primary"
                        }`}
                      >
                        Card / Apple &amp; Google Pay
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMode("hosted")}
                        className={`py-2.5 px-4 rounded-sm font-label text-label-sm uppercase transition-colors ${
                          paymentMode === "hosted"
                            ? "bg-primary text-on-primary"
                            : "text-on-surface-variant hover:text-primary"
                        }`}
                      >
                        Square Hosted Checkout
                      </button>
                    </div>
                  )}

                  {(!datesSelected || !guestValidation.success) && (
                    <div className="rounded-sm bg-surface-container-low border border-outline-variant p-4 font-body text-body-sm text-on-surface-variant flex items-center gap-2.5">
                      <Calendar className="h-4 w-4 text-secondary shrink-0" />
                      <span>
                        {!datesSelected
                          ? "Select your check-in and check-out dates above to unlock payment."
                          : !guestValidation.success
                            ? guestValidation.error.issues[0]?.message ||
                              "Complete your name, email, and phone number above to unlock payment."
                            : ""}
                      </span>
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
                      guestDetails={
                        guestValidation.success
                          ? guestValidation.data
                          : undefined
                      }
                      buyerEmail={guestEmail || user?.email}
                      enableApplePay={square.enableApplePay}
                      enableGooglePay={square.enableGooglePay}
                      disabled={!canPay}
                      onSuccess={({ bookingId, guestToken }) => {
                        toast.success(
                          "Reservation confirmed! Redirecting to your receipt..."
                        );
                        const tokenQs = guestToken
                          ? `&token=${encodeURIComponent(guestToken)}`
                          : "";
                        router.push(
                          `/checkout/confirmation?bookingId=${bookingId}${tokenQs}`
                        );
                      }}
                      onError={(message) => {
                        toast.error(message);
                      }}
                    />
                  ) : (
                    <div className="space-y-4">
                      <div className="rounded-sm bg-surface-container-low border border-outline-variant p-5 text-sm text-on-surface-variant space-y-2">
                        <p className="font-body text-title-md text-on-surface">
                          Redirect to Square Secure Checkout
                        </p>
                        <p className="font-body text-body-sm leading-relaxed">
                          You will be redirected to Square&apos;s official hosted
                          checkout page to pay{" "}
                          <span className="font-semibold text-primary">
                            {formatCurrency(pricing.chargeNowCents, currency)}
                          </span>{" "}
                          using Card, Apple Pay, or Google Pay, then returned
                          automatically to your Pender &amp; Silk confirmation
                          page.
                        </p>
                      </div>
                      <Button
                        type="button"
                        onClick={handleHostedCheckout}
                        disabled={!canPay || redirectingHosted}
                        className="w-full rounded-full bg-primary hover:bg-primary-container text-on-primary py-6 font-body text-label-lg transition-colors flex items-center justify-center gap-2"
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

              <div className="mt-6 flex gap-3 font-body text-body-sm text-on-surface-variant bg-surface-container-low p-4 rounded-sm border border-outline-variant">
                <ShieldCheck
                  size={18}
                  className="text-emerald-700 shrink-0 mt-0.5"
                />
                <p>
                  <strong className="text-on-surface">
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