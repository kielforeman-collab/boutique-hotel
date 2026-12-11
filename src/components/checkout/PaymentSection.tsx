/** @format */
"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Calendar,
  CreditCard,
  ExternalLink,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import type {
  ActiveSquarePublicConfig,
  StayPricingBreakdown,
} from "@/lib/types/payments";
import type { RatePlanKey } from "@/lib/services/ratePlanUtils";
import type {
  AvailabilityResponse,
  RoomSnapshot,
} from "@/components/checkout/checkoutTypes";
import type { GuestValidation } from "@/components/checkout/useGuestDetails";
import type { PromoAndVoucherState } from "@/components/checkout/usePromoAndVoucher";

const SquarePaymentForm = dynamic(
  () => import("@/components/checkout/SquarePaymentForm"),
  {
    ssr: false,
    loading: () => (
      <div className="h-44 rounded-md bg-surface-container-low border border-outline-variant flex items-center justify-center gap-2 font-label text-label-sm uppercase text-on-surface-variant">
        <Loader2 className="h-4 w-4 animate-spin text-primary" />
        Loading Secure Square Payment Fields...
      </div>
    ),
  }
);

interface PaymentSectionProps {
  square: ActiveSquarePublicConfig;
  policy: AvailabilityResponse["policy"];
  currency: string;
  paymentMode: "embedded" | "hosted";
  setPaymentMode: Dispatch<SetStateAction<"embedded" | "hosted">>;
  datesSelected: boolean;
  guestValidation: GuestValidation;
  appliedVoucher: PromoAndVoucherState["appliedVoucher"];
  pricing: StayPricingBreakdown;
  canPay: boolean;
  room: RoomSnapshot;
  checkIn: string;
  checkOut: string;
  ratePlan: RatePlanKey;
  bookingSourceCode: string | undefined;
  validPromoForCharge: string | undefined;
  selectedAddonIds: string[];
  guestEmail: string;
  user: { id: string; email?: string } | null;
  redirectingHosted: boolean;
  handleHostedCheckout: () => void;
  onBookingConfirmed: (
    bookingId: string,
    guestToken: string | null | undefined,
    message: string
  ) => void;
}

export function PaymentSection({
  square,
  policy,
  currency,
  paymentMode,
  setPaymentMode,
  datesSelected,
  guestValidation,
  appliedVoucher,
  pricing,
  canPay,
  room,
  checkIn,
  checkOut,
  ratePlan,
  bookingSourceCode,
  validPromoForCharge,
  selectedAddonIds,
  guestEmail,
  user,
  redirectingHosted,
  handleHostedCheckout,
  onBookingConfirmed,
}: PaymentSectionProps) {
  const [redeemingVoucherOnly, setRedeemingVoucherOnly] = useState(false);

  return (
<>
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

          {(() => {
            const voucherAppliedCents = appliedVoucher
              ? Math.min(
                  appliedVoucher.availableBalanceCents,
                  pricing.chargeNowCents
                )
              : 0;
            const cardDueNowCents = Math.max(
              0,
              pricing.chargeNowCents - voucherAppliedCents
            );
            const voucherCoversFullDue =
              Boolean(appliedVoucher) &&
              pricing.chargeNowCents > 0 &&
              cardDueNowCents === 0;

            if (voucherCoversFullDue && appliedVoucher) {
              return (
                <div className="space-y-4 rounded-md bg-emerald-50 border border-emerald-200 p-5">
                  <div className="space-y-1">
                    <p className="font-label text-[10px] uppercase text-emerald-800">
                      Gift Voucher Covers Full Due-Today Amount
                    </p>
                    <p className="font-body text-body-sm text-emerald-950">
                      Voucher <strong>{appliedVoucher.code}</strong>{" "}
                      covers{" "}
                      <strong>
                        {formatCurrency(voucherAppliedCents, currency)}
                      </strong>{" "}
                      — no credit card charge required today.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!canPay || redeemingVoucherOnly}
                    onClick={async () => {
                      if (!guestValidation.success) return;
                      setRedeemingVoucherOnly(true);
                      try {
                        const res = await fetch(
                          "/api/payments/square/charge",
                          {
                            method: "POST",
                            headers: {
                              "Content-Type": "application/json",
                            },
                            body: JSON.stringify({
                              roomId: room.id,
                              checkIn,
                              checkOut,
                              paymentPlan: pricing.paymentPlan,
                              ratePlan,
                              bookingSourceCode,
                              promoCode: validPromoForCharge,
                              voucherCode: appliedVoucher.code,
                              addonIds: selectedAddonIds,
                              guestDetails: guestValidation.data,
                              idempotencyKey: crypto.randomUUID(),
                            }),
                          }
                        );
                        const json = await res.json();
                        if (!res.ok || !json.success) {
                          toast.error(
                            json.error ||
                              "Could not complete voucher reservation."
                          );
                          return;
                        }
                        onBookingConfirmed(
                          json.bookingId,
                          json.guestToken,
                          "Reservation confirmed with Gift Voucher!"
                        );
                      } catch {
                        toast.error(
                          "Unexpected error completing voucher reservation."
                        );
                      } finally {
                        setRedeemingVoucherOnly(false);
                      }
                    }}
                    className="w-full h-12 rounded-full bg-primary hover:bg-primary-container text-on-primary font-body text-label-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    {redeemingVoucherOnly && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    <span>
                      Complete Reservation with Gift Voucher (CA$0.00 Due)
                    </span>
                  </button>
                </div>
              );
            }

            if (paymentMode === "embedded" && square.enableWebPaymentsSdk) {
              return (
                <SquarePaymentForm
                  environment={square.environment}
                  appId={square.appId}
                  locationId={square.locationId}
                  currency={currency}
                  amountCents={cardDueNowCents}
                  roomId={room.id}
                  roomName={room.name}
                  checkIn={checkIn}
                  checkOut={checkOut}
                  paymentPlan={pricing.paymentPlan}
                  ratePlan={ratePlan}
                  bookingSourceCode={bookingSourceCode}
                  promoCode={validPromoForCharge}
                  voucherCode={appliedVoucher?.code}
                  addonIds={selectedAddonIds}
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
                    onBookingConfirmed(
                      bookingId,
                      guestToken,
                      "Reservation confirmed! Redirecting to your receipt..."
                    );
                  }}
                  onError={(message) => {
                    toast.error(message);
                  }}
                />
              );
            }
            return (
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
            );
          })()}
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
    </>
  );
}
