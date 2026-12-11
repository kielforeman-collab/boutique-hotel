import { NextResponse, type NextRequest } from "next/server";
import type { Square } from "square";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { isLocalDevMode } from "@/lib/localDevMode";
import { formatSquareError, getActiveSquareContext } from "@/lib/square";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import { PurchaseGiftVoucherSchema } from "@/lib/types/vouchers";
import {
  activateAndDeliverGiftVoucher,
  createPendingGiftVoucher,
  lookupGiftVoucherByIdempotencyKey,
} from "@/lib/services/voucherService";
import {
  resolveVoucherPurchaseIdempotency,
  verifySquarePaymentAmount,
} from "@/lib/services/paymentUtils";
import { logger } from "@/lib/logger";
import { normalizeGuestEmail } from "@/lib/services/guestBookingUtils";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rl = await checkRateLimit({
      key: `gift-voucher-purchase:${ip}`,
      maxRequests: 8,
      windowMs: 10 * 60_000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${rl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const body = await request.json();
    const parsed = PurchaseGiftVoucherSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ||
            "Please complete all required gift voucher fields.",
        },
        { status: 400 }
      );
    }

    const {
      amountCents,
      purchaserName,
      purchaserEmail,
      recipientName,
      recipientEmail,
      personalMessage,
      sourceId,
      verificationToken,
      idempotencyKey,
    } = parsed.data;

    // Per-email velocity limit (audit #2 B9): the IP limit above doesn't
    // stop distributed card-testing against one purchaser identity.
    const emailRl = await checkRateLimit({
      key: `gift-voucher-purchase-email:${normalizeGuestEmail(purchaserEmail)}`,
      maxRequests: 5,
      windowMs: 60 * 60_000,
    });
    if (!emailRl.allowed) {
      return NextResponse.json(
        {
          error: `Too many requests. Please wait ${emailRl.retryAfterSeconds}s.`,
        },
        { status: 429 }
      );
    }

    const settings = await getPublicHotelSettings();
    const currency = (settings.currency || "CAD").toUpperCase();
    const isLocalFakePayment =
      isLocalDevMode() && sourceId.startsWith("local-dev-");

    // Idempotency pre-check (audit #2 A2): replay is scoped to the
    // purchaser email; a pending row from an interrupted attempt resumes
    // instead of minting a second voucher.
    const existing = await lookupGiftVoucherByIdempotencyKey(idempotencyKey);
    const decision = resolveVoucherPurchaseIdempotency({
      existing,
      requesterEmail: purchaserEmail,
    });

    if (decision.kind === "reject-foreign" || decision.kind === "reject-void") {
      return NextResponse.json(
        {
          error:
            "This purchase reference has already been used. Please refresh and try again.",
          canRotateKey: true,
        },
        { status: 409 }
      );
    }

    if (existing && existing.initial_amount_cents !== amountCents) {
      return NextResponse.json(
        {
          error:
            "This purchase reference was created for a different amount. Please refresh and try again.",
          canRotateKey: true,
        },
        { status: 409 }
      );
    }

    if (decision.kind === "replay-issued" && existing) {
      return NextResponse.json({
        success: true,
        voucher: {
          id: existing.id,
          code: existing.code,
          amountCents: existing.initial_amount_cents,
          currency: existing.currency,
          recipientName: existing.recipient_name,
          recipientEmail: existing.recipient_email,
        },
        emailStatus: "already_issued",
      });
    }

    if (!isLocalFakePayment && !settings.enable_web_payments_sdk) {
      return NextResponse.json(
        { error: "Embedded card payments are currently disabled." },
        { status: 400 }
      );
    }

    // Pending row BEFORE Square capture: a crash after capture leaves a
    // resumable record keyed by the idempotency key, never an orphan.
    const pending =
      decision.kind === "resume-pending" && existing
        ? existing
        : await createPendingGiftVoucher({
            amountCents,
            currency,
            purchaserName,
            purchaserEmail,
            recipientName,
            recipientEmail,
            personalMessage,
            idempotencyKey,
          });

    let squarePaymentId: string | null = null;

    if (isLocalFakePayment) {
      squarePaymentId = `local_sq_voucher_${idempotencyKey.slice(0, 12)}`;
    } else {
      const { client: squareClient, config } = await getActiveSquareContext();
      const paymentRes = await squareClient.payments.create({
        idempotencyKey,
        sourceId,
        locationId: config.locationId,
        autocomplete: true,
        amountMoney: {
          amount: BigInt(amountCents),
          currency: currency as Square.Currency,
        },
        verificationToken: verificationToken || undefined,
        buyerEmailAddress: purchaserEmail,
        note: `${settings.hotel_name} Digital Gift Voucher for ${recipientName}`.slice(
          0,
          490
        ),
      });

      const sqPayment = paymentRes.payment;
      if (!sqPayment || sqPayment.status !== "COMPLETED") {
        return NextResponse.json(
          { error: "Square did not complete the gift voucher payment." },
          { status: 402 }
        );
      }

      // Never mint against the request's claimed amount (audit #2 A2):
      // the captured Square amount/currency must match exactly. On
      // mismatch the voucher stays pending for admin follow-up.
      const verification = verifySquarePaymentAmount({
        amountMoney: sqPayment.amountMoney,
        expectedAmountCents: amountCents,
        expectedCurrency: currency,
      });
      if (!verification.ok) {
        logger.error("Gift voucher Square amount verification failed", {
          reason: verification.reason,
          voucherId: pending.id,
          squarePaymentId: sqPayment.id ?? null,
          expectedAmountCents: amountCents,
          expectedCurrency: currency,
        });
        return NextResponse.json(
          {
            error:
              "Payment amount could not be verified. Please contact the concierge desk before retrying.",
          },
          { status: 409 }
        );
      }
      squarePaymentId = sqPayment.id ?? null;
    }

    const { voucher, emailStatus } = await activateAndDeliverGiftVoucher({
      voucherId: pending.id,
      squarePaymentId,
      sendEmail: true,
    });

    return NextResponse.json({
      success: true,
      voucher: {
        id: voucher.id,
        code: voucher.code,
        amountCents: voucher.initial_amount_cents,
        currency: voucher.currency,
        recipientName: voucher.recipient_name,
        recipientEmail: voucher.recipient_email,
      },
      emailStatus,
    });
  } catch (err) {
    logger.error("Gift voucher purchase error", { error: err });
    const formatted = formatSquareError(err);
    return NextResponse.json(
      { error: formatted.message },
      { status: formatted.statusCode }
    );
  }
}
