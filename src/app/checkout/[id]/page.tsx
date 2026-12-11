/** @format */
"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { toast } from "sonner";
import { validateSuiteOccupancy } from "@/lib/services/guestBookingUtils";
import type { PaymentPlan } from "@/lib/types/payments";
import type { RatePlanKey } from "@/lib/services/ratePlanUtils";
import type {
  AvailabilityResponse,
  RatePlanQuote,
} from "@/components/checkout/checkoutTypes";
import { useGuestDetails } from "@/components/checkout/useGuestDetails";
import { usePromoAndVoucher } from "@/components/checkout/usePromoAndVoucher";
import { StayDatesSection } from "@/components/checkout/StayDatesSection";
import { GuestDetailsSection } from "@/components/checkout/GuestDetailsSection";
import { StayAddonsSection } from "@/components/checkout/StayAddonsSection";
import { RatePlanSection } from "@/components/checkout/RatePlanSection";
import { PaymentScheduleSection } from "@/components/checkout/PaymentScheduleSection";
import { PaymentSection } from "@/components/checkout/PaymentSection";
import { OrderSummary } from "@/components/checkout/OrderSummary";
import {
  ChevronRight,
  ErrorState,
  LoadingState,
} from "@/components/checkout/CheckoutStates";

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
  const [ratePlan, setRatePlan] = useState<RatePlanKey>("flexible");
  const [paymentMode, setPaymentMode] = useState<"embedded" | "hosted">(
    "embedded"
  );

  const [data, setData] = useState<AvailabilityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [redirectingHosted, setRedirectingHosted] = useState(false);
  const [user, setUser] = useState<{ id: string; email?: string } | null>(null);

  const guest = useGuestDetails({
    adults: Math.max(1, Number(searchParams.get("adults") || 2) || 2),
    children: Math.max(0, Number(searchParams.get("children") || 0) || 0),
  });
  const { guestName, guestEmail, setGuestEmail, adults, children, guestValidation } =
    guest;

  const promo = usePromoAndVoucher(data?.pricing?.chargeNowCents ?? 0);
  const { selectedAddonIds, appliedPromoCode, appliedVoucher, addonQueryKey } =
    promo;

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
  }, [setGuestEmail]);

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
        qs.set("ratePlan", ratePlan);
        if (appliedPromoCode) qs.set("promoCode", appliedPromoCode);
        if (addonQueryKey) qs.set("addons", addonQueryKey);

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
  }, [
    roomId,
    checkIn,
    checkOut,
    paymentPlan,
    ratePlan,
    appliedPromoCode,
    addonQueryKey,
  ]);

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
      const validPromo =
        appliedPromoCode && !data.dynamicPricing?.promoError
          ? appliedPromoCode
          : undefined;
      const res = await fetch("/api/payments/square/checkout-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: data.room.id,
          checkIn,
          checkOut,
          paymentPlan: data.pricing.paymentPlan,
          ratePlan,
          bookingSourceCode,
          promoCode: validPromo,
          addonIds: selectedAddonIds,
          guestDetails: guestValidation.data,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.url) {
        throw new Error(json.error || "Could not create Square Checkout link.");
      }

      window.location.assign(json.url);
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
  const dynamicPricing = data.dynamicPricing;
  const availableAddons = data.availableAddons ?? [];
  const validPromoForCharge =
    appliedPromoCode && !dynamicPricing?.promoError
      ? appliedPromoCode
      : undefined;
  const currency = pricing.currency || "CAD";
  const isMultiNight = datesSelected && pricing.nights > 1;

  const handleSelectRatePlan = (plan: RatePlanQuote) => {
    setRatePlan(plan.key);
    if (plan.requiresFullPayment) {
      setPaymentPlan("full");
    }
  };

  const handleBookingConfirmed = (
    bookingId: string,
    guestToken: string | null | undefined,
    message: string
  ) => {
    toast.success(message);
    const tokenQs = guestToken
      ? `&token=${encodeURIComponent(guestToken)}`
      : "";
    router.push(`/checkout/confirmation?bookingId=${bookingId}${tokenQs}`);
  };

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
            <StayDatesSection
              data={data}
              room={room}
              policy={policy}
              checkIn={checkIn}
              checkOut={checkOut}
              setCheckIn={setCheckIn}
              setCheckOut={setCheckOut}
              datesSelected={datesSelected}
              refreshing={refreshing}
              currency={currency}
              guestName={guestName}
              guestEmail={guestEmail}
            />

            <GuestDetailsSection
              guest={guest}
              room={room}
              user={user}
              loginReturnHref={loginReturnHref}
              occupancyCheck={occupancyCheck}
            />

            <StayAddonsSection
              availableAddons={availableAddons}
              selectedAddonIds={selectedAddonIds}
              toggleAddon={promo.toggleAddon}
              datesSelected={datesSelected}
              pricing={pricing}
              currency={currency}
            />

            <RatePlanSection
              datesSelected={datesSelected}
              ratePlanQuotes={data.ratePlanQuotes}
              ratePlan={ratePlan}
              onSelectRatePlan={handleSelectRatePlan}
              currency={currency}
            />

            <PaymentScheduleSection
              isMultiNight={isMultiNight}
              ratePlan={ratePlan}
              policy={policy}
              paymentPlan={paymentPlan}
              setPaymentPlan={setPaymentPlan}
              pricing={pricing}
              currency={currency}
            />

            <PaymentSection
              square={square}
              policy={policy}
              currency={currency}
              paymentMode={paymentMode}
              setPaymentMode={setPaymentMode}
              datesSelected={datesSelected}
              guestValidation={guestValidation}
              appliedVoucher={appliedVoucher}
              pricing={pricing}
              canPay={canPay}
              room={room}
              checkIn={checkIn}
              checkOut={checkOut}
              ratePlan={ratePlan}
              bookingSourceCode={bookingSourceCode}
              validPromoForCharge={validPromoForCharge}
              selectedAddonIds={selectedAddonIds}
              guestEmail={guestEmail}
              user={user}
              redirectingHosted={redirectingHosted}
              handleHostedCheckout={handleHostedCheckout}
              onBookingConfirmed={handleBookingConfirmed}
            />
          </div>

          <OrderSummary
            room={room}
            pricing={pricing}
            policy={policy}
            currency={currency}
            datesSelected={datesSelected}
            dynamicPricing={dynamicPricing}
            promo={promo}
            refreshing={refreshing}
          />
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
