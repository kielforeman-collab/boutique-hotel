/** @format */
"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import type { Square } from "square";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  bigIntToNumber,
  formatSquareError,
  getActiveSquareContext,
} from "@/lib/square";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import { calculateRefundEligibility } from "@/lib/services/pricing";
import { recomputeBookingRollup } from "@/lib/services/bookingLedger";

async function issueSquareRefundsForAmount(params: {
  bookingId: string;
  targetRefundCents: number;
  reason: string;
  initiatedBy: string;
  isAdminOverride: boolean;
}) {
  const admin = createAdminClient();
  const { client: squareClient } = await getActiveSquareContext();

  const { data: payments } = await admin
    .from("booking_payments")
    .select("*")
    .eq("booking_id", params.bookingId)
    .in("status", ["completed", "partially_refunded"])
    .not("square_payment_id", "is", null)
    .order("created_at", { ascending: false });

  let remainingToRefund = params.targetRefundCents;
  let totalRefundedThisCall = 0;
  const refundIds: string[] = [];

  for (const pay of payments ?? []) {
    if (remainingToRefund <= 0) break;

    const refundableOnPayment = Math.max(
      0,
      Number(pay.amount_cents || 0) - Number(pay.refunded_cents || 0)
    );
    if (refundableOnPayment <= 0 || !pay.square_payment_id) continue;

    const chunkCents = Math.min(remainingToRefund, refundableOnPayment);
    const idempotencyKey = crypto.randomUUID();
    const currency = (pay.currency || "CAD").toUpperCase() as Square.Currency;

    const refundRes = await squareClient.refunds.refundPayment({
      idempotencyKey,
      paymentId: pay.square_payment_id,
      amountMoney: {
        amount: BigInt(chunkCents),
        currency,
      },
      reason: params.reason.slice(0, 192),
    });

    const sqRefund = refundRes.refund;
    const mappedStatus =
      sqRefund?.status === "COMPLETED"
        ? "completed"
        : sqRefund?.status === "FAILED"
          ? "failed"
          : sqRefund?.status === "REJECTED"
            ? "rejected"
            : "pending";

    await admin.from("booking_refunds").insert({
      booking_id: params.bookingId,
      booking_payment_id: pay.id,
      square_refund_id: sqRefund?.id ?? null,
      idempotency_key: idempotencyKey,
      currency,
      amount_cents: chunkCents,
      status: mappedStatus === "pending" ? "completed" : mappedStatus,
      reason: params.reason,
      initiated_by: params.initiatedBy,
      is_admin_override: params.isAdminOverride,
    });

    const newRefundedCents = Number(pay.refunded_cents || 0) + chunkCents;
    await admin
      .from("booking_payments")
      .update({
        refunded_cents: newRefundedCents,
        status:
          newRefundedCents >= Number(pay.amount_cents || 0)
            ? "refunded"
            : "partially_refunded",
        updated_at: new Date().toISOString(),
      })
      .eq("id", pay.id);

    if (sqRefund?.id) refundIds.push(sqRefund.id);
    totalRefundedThisCall += chunkCents;
    remainingToRefund -= chunkCents;
  }

  return { totalRefundedThisCall, refundIds };
}

/**
 * Cancels an existing reservation with ownership verification, 24-hour policy check,
 * 1-night deposit retention (< 24h), and automated Square refunds.
 */
export async function cancelBooking(bookingId: string) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Please sign in to cancel a reservation." };
    }

    const admin = createAdminClient();
    const [{ data: profile }, { data: booking }, settings] = await Promise.all([
      admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      admin.from("bookings").select("*").eq("id", bookingId).maybeSingle(),
      getPublicHotelSettings(),
    ]);

    if (!booking) {
      return { success: false, error: "Reservation not found." };
    }

    const isAdmin = profile?.role === "admin";
    if (booking.user_id !== user.id && !isAdmin) {
      return {
        success: false,
        error: "You are not authorized to cancel this reservation.",
      };
    }

    if (booking.status === "cancelled") {
      return { success: false, error: "This reservation is already cancelled." };
    }

    const eligibility = calculateRefundEligibility(
      {
        check_in: String(booking.check_in),
        nightly_rate_cents: Number(booking.nightly_rate_cents || 0),
        deposit_required_cents: Number(booking.deposit_required_cents || 0),
        amount_paid_cents: Number(booking.amount_paid_cents || 0),
        amount_refunded_cents: Number(booking.amount_refunded_cents || 0),
      },
      settings
    );

    let refundedCents = 0;
    if (eligibility.refundableCents > 0) {
      const refundResult = await issueSquareRefundsForAmount({
        bookingId: booking.id,
        targetRefundCents: eligibility.refundableCents,
        reason: eligibility.isFreeWindow
          ? `Guest cancelled within free ${settings.free_cancellation_hours}h window`
          : `Guest cancelled within ${settings.free_cancellation_hours}h (1-night deposit retained)`,
        initiatedBy: user.id,
        isAdminOverride: false,
      });
      refundedCents = refundResult.totalRefundedThisCall;
    }

    await admin
      .from("bookings")
      .update({
        status: "cancelled",
        cancelled_at: new Date().toISOString(),
        cancellation_reason: eligibility.isFreeWindow
          ? "Guest cancellation (free window)"
          : "Guest cancellation (1-night deposit retained)",
        expires_at: null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", booking.id);

    await recomputeBookingRollup(booking.id);

    revalidatePath("/profile");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/bookings");

    return {
      success: true,
      refundedCents,
      retainedDepositCents: eligibility.retainedDepositCents,
      currency: booking.currency || settings.currency || "CAD",
    };
  } catch (err) {
    const formatted = formatSquareError(err);
    console.error("Cancel booking error:", err);
    return { success: false, error: formatted.message };
  }
}

/**
 * Admin-only override refund (supports full refund even inside the 24h penalty window or partial goodwill refunds).
 */
export async function adminRefundBooking(params: {
  bookingId: string;
  amountCents: number;
  reason: string;
}) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const admin = createAdminClient();
    const { data: profile } = await admin
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return { success: false, error: "Administrator privileges required." };
    }

    const { data: booking } = await admin
      .from("bookings")
      .select("*")
      .eq("id", params.bookingId)
      .maybeSingle();

    if (!booking) {
      return { success: false, error: "Reservation not found." };
    }

    const maxRefundable = Math.max(
      0,
      Number(booking.amount_paid_cents || 0) -
        Number(booking.amount_refunded_cents || 0)
    );

    const safeAmountCents = Math.min(
      Math.max(0, Math.round(params.amountCents)),
      maxRefundable
    );

    if (safeAmountCents <= 0) {
      return {
        success: false,
        error: "No refundable balance remains on this reservation.",
      };
    }

    const { totalRefundedThisCall } = await issueSquareRefundsForAmount({
      bookingId: booking.id,
      targetRefundCents: safeAmountCents,
      reason: params.reason.trim() || "Admin override refund",
      initiatedBy: user.id,
      isAdminOverride: true,
    });

    await recomputeBookingRollup(booking.id);

    revalidatePath("/profile");
    revalidatePath("/admin/dashboard");
    revalidatePath("/admin/bookings");

    return {
      success: true,
      refundedCents: totalRefundedThisCall,
    };
  } catch (err) {
    const formatted = formatSquareError(err);
    console.error("Admin refund error:", err);
    return { success: false, error: formatted.message };
  }
}

/**
 * Fallback reconciliation for /checkout/confirmation if a guest returns from Square Hosted Checkout
 * before the asynchronous webhook arrives.
 */
export async function syncBookingPaymentStatus(bookingId: string) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { success: false, error: "Authentication required." };
    }

    const admin = createAdminClient();
    const [{ data: profile }, { data: booking }] = await Promise.all([
      admin.from("profiles").select("role").eq("id", user.id).maybeSingle(),
      admin
        .from("bookings")
        .select("*, rooms(name, category, image_url)")
        .eq("id", bookingId)
        .maybeSingle(),
    ]);

    if (!booking) {
      return { success: false, error: "Reservation not found." };
    }

    if (booking.user_id !== user.id && profile?.role !== "admin") {
      return { success: false, error: "Unauthorized." };
    }

    const { data: pendingPayments } = await admin
      .from("booking_payments")
      .select("*")
      .eq("booking_id", booking.id)
      .eq("status", "pending")
      .not("square_order_id", "is", null);

    if (pendingPayments && pendingPayments.length > 0) {
      try {
        const { client: squareClient } = await getActiveSquareContext();
        for (const pending of pendingPayments) {
          if (!pending.square_order_id) continue;
          const orderRes = await squareClient.orders.get({
            orderId: pending.square_order_id,
          });
          const tenders = orderRes.order?.tenders ?? [];
          const completedTender = tenders.find((t) => Boolean(t.paymentId));
          if (completedTender?.paymentId) {
            const payRes = await squareClient.payments.get({
              paymentId: completedTender.paymentId,
            });
            const sqPay = payRes.payment;
            if (sqPay?.status === "COMPLETED") {
              await admin
                .from("booking_payments")
                .update({
                  status: "completed",
                  amount_cents:
                    bigIntToNumber(sqPay.amountMoney?.amount) ||
                    Number(pending.amount_cents),
                  square_payment_id: sqPay.id,
                  receipt_url: sqPay.receiptUrl ?? null,
                  card_brand: sqPay.cardDetails?.card?.cardBrand ?? null,
                  card_last_4: sqPay.cardDetails?.card?.last4 ?? null,
                  paid_at: new Date().toISOString(),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", pending.id);
            }
          }
        }
        await recomputeBookingRollup(booking.id);
      } catch (syncErr) {
        console.warn("Square fallback sync skipped:", syncErr);
      }
    }

    const [{ data: freshBooking }, { data: payments }] = await Promise.all([
      admin
        .from("bookings")
        .select("*, rooms(name, category, image_url)")
        .eq("id", booking.id)
        .single(),
      admin
        .from("booking_payments")
        .select("*")
        .eq("booking_id", booking.id)
        .order("created_at", { ascending: false }),
    ]);

    return {
      success: true,
      booking: freshBooking,
      payments: payments ?? [],
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Sync failed.",
    };
  }
}

/**
 * Legacy alias kept temporarily so any older imports compile while delegating to safe cancelBooking.
 */
export async function deleteBooking(bookingId: string) {
  return cancelBooking(bookingId);
}