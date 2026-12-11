import { NextResponse, type NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { WebhooksHelper } from "square";
import { z } from "zod";
import { createAdminClient } from "@/utils/supabase/admin";
import { getServerSquareRuntimeConfig } from "@/lib/services/settingsService";
import { recomputeBookingRollup } from "@/lib/services/bookingLedger";
import {
  mapSquareRefundStatus,
  planGroupDashboardRefund,
  resolveGroupWebhookReconciliation,
  resolveLedgerPaymentStatus,
  resolveRefundPaymentStatus,
  resolveWebhookClaim,
  resolveVoucherDisputeAction,
} from "@/lib/services/paymentUtils";
import { deterministicUuid } from "@/lib/security";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SquareWebhookEventSchema = z.object({
  event_id: z.string().min(1).optional(),
  type: z.string().min(1).optional(),
  merchant_id: z.string().optional(),
  data: z
    .object({
      id: z.string().optional(),
      object: z
        .object({
          payment: z.record(z.string(), z.unknown()).optional(),
          refund: z.record(z.string(), z.unknown()).optional(),
          dispute: z.record(z.string(), z.unknown()).optional(),
        })
        .optional(),
    })
    .optional(),
});

function deriveTrustedWebhookUrl(request: NextRequest): string {
  // Never trust raw X-Forwarded-Host headers when computing HMAC signed URLs
  return `${request.nextUrl.origin}/api/webhooks/square`;
}

async function verifyAgainstConfiguredSecrets(
  rawBody: string,
  signatureHeader: string,
  request: NextRequest
): Promise<boolean> {
  const activeConfig = await getServerSquareRuntimeConfig();
  const candidates: Array<{ signatureKey: string; notificationUrl: string }> = [];

  const fallbackUrl = deriveTrustedWebhookUrl(request);

  if (activeConfig.webhookSignatureKey) {
    candidates.push({
      signatureKey: activeConfig.webhookSignatureKey,
      notificationUrl: activeConfig.webhookUrl || fallbackUrl,
    });
  }

  const altEnv =
    activeConfig.environment === "production" ? "sandbox" : "production";
  const altConfig = await getServerSquareRuntimeConfig(altEnv);
  if (altConfig.webhookSignatureKey) {
    candidates.push({
      signatureKey: altConfig.webhookSignatureKey,
      notificationUrl: altConfig.webhookUrl || fallbackUrl,
    });
  }

  for (const candidate of candidates) {
    try {
      const valid = await WebhooksHelper.verifySignature({
        requestBody: rawBody,
        signatureHeader,
        signatureKey: candidate.signatureKey,
        notificationUrl: candidate.notificationUrl,
      });
      if (valid) return true;
    } catch {
      // Continue trying remaining candidates
    }
  }

  return false;
}

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Audit #2 A3: a refunded/disputed gift-voucher purchase must not leave a
 * live voucher behind. Voids the voucher; if it was already (partially)
 * redeemed, flags it for admin follow-up instead of editing ledgers.
 */
async function voidVoucherForSquarePayment(
  admin: AdminClient,
  squarePaymentId: string,
  source: string,
  externalId: string
): Promise<void> {
  const { data: vouchers } = await admin
    .from("gift_vouchers")
    .select("id, status, initial_amount_cents, remaining_amount_cents")
    .eq("square_payment_id", squarePaymentId);

  for (const voucher of vouchers ?? []) {
    const action = resolveVoucherDisputeAction({
      status: String(voucher.status),
      initialAmountCents: Number(voucher.initial_amount_cents || 0),
      remainingAmountCents: Number(voucher.remaining_amount_cents || 0),
    });
    if (action.kind === "already-void") continue;

    const now = new Date().toISOString();
    const update: Record<string, unknown> = {
      status: "void",
      remaining_amount_cents: 0,
      updated_at: now,
    };
    if (action.kind === "void-and-flag") {
      update.dispute_flagged_at = now;
      update.dispute_note =
        `${source} ${externalId}: voucher voided after ` +
        `${action.redeemedCents} cents had already been redeemed.`;
      logger.warn("Gift voucher voided after partial redemption", {
        voucherId: voucher.id,
        squarePaymentId,
        source,
        externalId,
        redeemedCents: action.redeemedCents,
      });
    }
    await admin.from("gift_vouchers").update(update).eq("id", voucher.id);
  }
}

export async function POST(request: NextRequest) {
  let claimedEventId: string | null = null;
  let adminClient: ReturnType<typeof createAdminClient> | null = null;

  try {
    const rawBody = await request.text();
    const signatureHeader =
      request.headers.get("x-square-hmacsha256-signature") ?? "";

    if (!signatureHeader || !rawBody) {
      return NextResponse.json(
        { error: "Missing Square webhook signature or payload." },
        { status: 403 }
      );
    }

    const isValid = await verifyAgainstConfiguredSecrets(
      rawBody,
      signatureHeader,
      request
    );

    if (!isValid) {
      return NextResponse.json(
        { error: "Invalid Square webhook signature." },
        { status: 403 }
      );
    }

    const parsedEvent = SquareWebhookEventSchema.safeParse(JSON.parse(rawBody));
    if (!parsedEvent.success) {
      return NextResponse.json(
        { error: "Malformed Square webhook payload." },
        { status: 400 }
      );
    }

    const event = parsedEvent.data;
    const eventId = event.event_id;
    const eventType = event.type ?? "unknown";

    if (!eventId) {
      return NextResponse.json({ received: true });
    }

    const admin = createAdminClient();
    adminClient = admin;

    // Idempotency guard: claim event_id as "received" before processing; mark "processed" only after success.
    const { data: insertedEvent, error: insertError } = await admin
      .from("square_webhook_events")
      .upsert(
        {
          event_id: eventId,
          event_type: eventType,
          merchant_id: event.merchant_id ?? null,
          payload: event,
          status: "received",
        },
        { onConflict: "event_id", ignoreDuplicates: true }
      )
      .select("event_id")
      .maybeSingle();

    if (insertError) {
      logger.error("Webhook idempotency insert error", { error: insertError.message });
      return NextResponse.json(
        { error: "Temporary database error recording webhook event." },
        { status: 500 }
      );
    }

    if (!insertedEvent) {
      // Audit #2 F6 (Dec 7 B1 residual): a row stuck in "received" past the
      // reclaim window means the claiming delivery died mid-processing.
      // Reclaim it atomically (conditional on the stale timestamp, so two
      // concurrent retries cannot both win) and reprocess; handler branches
      // are idempotent. Fresh or processed rows stay duplicates.
      const { data: existingEvent } = await admin
        .from("square_webhook_events")
        .select("status, received_at")
        .eq("event_id", eventId)
        .maybeSingle();
      const receivedAtMs = existingEvent?.received_at
        ? Date.parse(String(existingEvent.received_at))
        : null;
      const claim = resolveWebhookClaim({
        existingStatus: existingEvent?.status
          ? String(existingEvent.status)
          : null,
        receivedAtMs,
        nowMs: Date.now(),
      });
      let reclaimed = false;
      if (claim === "reclaim-stale-received" && existingEvent?.received_at) {
        const { data: reclaimRow } = await admin
          .from("square_webhook_events")
          .update({ received_at: new Date().toISOString() })
          .eq("event_id", eventId)
          .eq("status", "received")
          .eq("received_at", existingEvent.received_at)
          .select("event_id")
          .maybeSingle();
        reclaimed = Boolean(reclaimRow);
        if (reclaimed) {
          logger.warn("Reclaimed stale received webhook event", {
            eventId,
            eventType,
          });
        }
      }
      if (!reclaimed) {
        return NextResponse.json({ received: true, duplicate: true });
      }
    }
    claimedEventId = eventId;

    let affectedBookingId: string | null = null;

    if (eventType === "payment.updated" || eventType === "payment.created") {
      const payment = event.data?.object?.payment;
      if (payment) {
        const sqPaymentId = String(payment.id ?? "");
        const sqOrderId = payment.order_id ? String(payment.order_id) : null;
        const sqReferenceId = payment.reference_id
          ? String(payment.reference_id)
          : null;
        const sqStatus = String(payment.status ?? "");
        const amountMoney = payment.amount_money as
          | { amount?: number; currency?: string }
          | undefined;
        const refundedMoney = payment.refunded_money as
          | { amount?: number }
          | undefined;
        const cardDetails = payment.card_details as
          | { card?: { card_brand?: string; last_4?: string } }
          | undefined;

        // Locate matching booking_payments row(s) by square_payment_id,
        // square_order_id, or (for post-capture group crash recovery before
        // square_payment_id was stamped) booking_groups.id via reference_id.
        let ledgerRows: Array<{ id: string; booking_id: string; status: string }> =
          [];
        let matchedGroupId: string | null = null;

        if (sqPaymentId) {
          const { data } = await admin
            .from("booking_payments")
            .select("id, booking_id, status")
            .eq("square_payment_id", sqPaymentId);
          ledgerRows = (data ?? []) as Array<{
            id: string;
            booking_id: string;
            status: string;
          }>;
        }

        if (ledgerRows.length === 0 && sqOrderId) {
          const { data } = await admin
            .from("booking_payments")
            .select("id, booking_id, status")
            .eq("square_order_id", sqOrderId);
          ledgerRows = (data ?? []) as Array<{
            id: string;
            booking_id: string;
            status: string;
          }>;
        }

        if (ledgerRows.length === 0 && sqReferenceId) {
          const { data: groupBookings } = await admin
            .from("bookings")
            .select("id")
            .eq("booking_group_id", sqReferenceId);
          const groupBookingIds = (groupBookings ?? []).map((b) =>
            String(b.id)
          );
          if (groupBookingIds.length > 0) {
            const { data } = await admin
              .from("booking_payments")
              .select("id, booking_id, status")
              .in("booking_id", groupBookingIds)
              .eq("method", "square_web")
              .eq("status", "pending");
            ledgerRows = (data ?? []) as Array<{
              id: string;
              booking_id: string;
              status: string;
            }>;
            if (ledgerRows.length > 0) {
              matchedGroupId = sqReferenceId;
            }
          }
        }

        const isGroupPayment = ledgerRows.length > 1;
        const ledgerRow = ledgerRows[0] ?? null;

        if (ledgerRow && isGroupPayment) {
          // Multi-suite group payment: reconcile any pending rows left by a
          // post-capture crash without overwriting completed/refunded rows.
          const nowIso = new Date().toISOString();
          const metaUpdate: Record<string, unknown> = {
            square_payment_id: sqPaymentId || undefined,
            square_order_id: sqOrderId || undefined,
            receipt_url: payment.receipt_url
              ? String(payment.receipt_url)
              : undefined,
            card_brand: cardDetails?.card?.card_brand ?? undefined,
            card_last_4: cardDetails?.card?.last_4 ?? undefined,
            updated_at: nowIso,
          };

          const reconciliation = resolveGroupWebhookReconciliation({
            squareStatus: sqStatus,
            siblingStatuses: ledgerRows.map((r) => r.status),
          });

          if (reconciliation === "complete-pending") {
            const pendingRows = ledgerRows.filter((r) => r.status === "pending");
            const nonPendingRows = ledgerRows.filter(
              (r) => r.status !== "pending"
            );
            await admin
              .from("booking_payments")
              .update({
                ...metaUpdate,
                status: "completed",
                paid_at: nowIso,
              })
              .in(
                "id",
                pendingRows.map((r) => r.id)
              );
            if (nonPendingRows.length > 0) {
              await admin
                .from("booking_payments")
                .update(metaUpdate)
                .in(
                  "id",
                  nonPendingRows.map((r) => r.id)
                );
            }

            const affectedIds = [
              ...new Set(ledgerRows.map((r) => r.booking_id)),
            ];
            for (const bookingId of affectedIds) {
              await recomputeBookingRollup(bookingId);
            }

            let groupIdToConfirm = matchedGroupId;
            if (!groupIdToConfirm) {
              const { data: bookingRow } = await admin
                .from("bookings")
                .select("booking_group_id")
                .eq("id", ledgerRow.booking_id)
                .maybeSingle();
              if (bookingRow?.booking_group_id) {
                groupIdToConfirm = String(bookingRow.booking_group_id);
              }
            }
            if (groupIdToConfirm) {
              await admin
                .from("booking_groups")
                .update({
                  status: "confirmed",
                  square_payment_id: sqPaymentId || undefined,
                  updated_at: nowIso,
                })
                .eq("id", groupIdToConfirm)
                .neq("status", "confirmed");
            }
          } else if (reconciliation === "fail-pending") {
            const failStatus = sqStatus === "CANCELED" ? "canceled" : "failed";
            await admin
              .from("booking_payments")
              .update({
                ...metaUpdate,
                status: failStatus,
              })
              .in(
                "id",
                ledgerRows.map((r) => r.id)
              );
            for (const bookingId of [
              ...new Set(ledgerRows.map((r) => r.booking_id)),
            ]) {
              await recomputeBookingRollup(bookingId);
            }
          } else {
            await admin
              .from("booking_payments")
              .update(metaUpdate)
              .in(
                "id",
                ledgerRows.map((r) => r.id)
              );
          }
          affectedBookingId = ledgerRow.booking_id;
        } else if (ledgerRow) {
          affectedBookingId = ledgerRow.booking_id;

          const updateFields: Record<string, unknown> = {
            square_payment_id: sqPaymentId || undefined,
            receipt_url: payment.receipt_url
              ? String(payment.receipt_url)
              : undefined,
            card_brand: cardDetails?.card?.card_brand ?? undefined,
            card_last_4: cardDetails?.card?.last_4 ?? undefined,
            updated_at: new Date().toISOString(),
          };

          if (refundedMoney?.amount !== undefined) {
            updateFields.refunded_cents = Number(refundedMoney.amount);
          }

          // Monotonic guard: never downgrade a completed/refunded payment
          const nextLedgerStatus = resolveLedgerPaymentStatus({
            squareStatus: sqStatus,
            currentStatus: ledgerRow.status,
            refundedCents: Number(refundedMoney?.amount ?? 0),
            amountCents: Number(amountMoney?.amount ?? 0),
          });
          if (nextLedgerStatus) {
            updateFields.status = nextLedgerStatus;
          }
          if (sqStatus === "COMPLETED") {
            if (amountMoney?.amount !== undefined) {
              updateFields.amount_cents = Number(amountMoney.amount);
            }
            updateFields.paid_at = new Date().toISOString();
          }

          await admin
            .from("booking_payments")
            .update(updateFields)
            .eq("id", ledgerRow.id);

          await recomputeBookingRollup(ledgerRow.booking_id);
        }
      }
    } else if (eventType === "refund.updated" || eventType === "refund.created") {
      const refund = event.data?.object?.refund;
      if (refund) {
        const sqRefundId = String(refund.id ?? "");
        const sqPaymentId = refund.payment_id ? String(refund.payment_id) : null;
        const sqStatus = String(refund.status ?? "");
        const amountMoney = refund.amount_money as
          | { amount?: number; currency?: string }
          | undefined;

        const mappedStatus = mapSquareRefundStatus(sqStatus);

        // Ledger rows sharing this Square payment: 1 for a single booking,
        // 2-4 for a group booking. Multi-row select — .maybeSingle() here
        // silently dropped dashboard refunds on group stays (audit #2 F1).
        const { data: ledgerData } = sqPaymentId
          ? await admin
              .from("booking_payments")
              .select("id, booking_id, amount_cents, refunded_cents, currency")
              .eq("square_payment_id", sqPaymentId)
          : { data: [] };
        const ledgerRows = (ledgerData ?? []) as Array<{
          id: string;
          booking_id: string;
          amount_cents: number;
          refunded_cents: number | null;
          currency: string | null;
        }>;

        // Existing refund rows: by Square refund id (service-created or
        // first dashboard leg) plus deterministic per-leg keys (remaining
        // dashboard legs). Merge deduped by row id.
        const legKeys = ledgerRows.map((row) =>
          deterministicUuid(`dashboard-refund:${sqRefundId}:${row.id}`)
        );
        const [{ data: bySquareId }, { data: byLegKey }] = await Promise.all([
          admin
            .from("booking_refunds")
            .select("id, booking_id, booking_payment_id")
            .eq("square_refund_id", sqRefundId),
          legKeys.length > 0
            ? admin
                .from("booking_refunds")
                .select("id, booking_id, booking_payment_id")
                .in("idempotency_key", legKeys)
            : Promise.resolve({ data: [] }),
        ]);
        const existingRefunds = [
          ...new Map(
            [...(bySquareId ?? []), ...(byLegKey ?? [])].map((r) => [r.id, r])
          ).values(),
        ];

        if (existingRefunds.length > 0) {
          affectedBookingId = existingRefunds[0].booking_id;
          await admin
            .from("booking_refunds")
            .update({
              status: mappedStatus,
              updated_at: new Date().toISOString(),
            })
            .in(
              "id",
              existingRefunds.map((r) => r.id)
            );

          if (mappedStatus === "completed") {
            const paymentIds = [
              ...new Set(existingRefunds.map((r) => r.booking_payment_id)),
            ];
            for (const bookingPaymentId of paymentIds) {
              const { data: allPaymentRefunds } = await admin
                .from("booking_refunds")
                .select("amount_cents")
                .eq("booking_payment_id", bookingPaymentId)
                .eq("status", "completed");

              const sumRefunded = (allPaymentRefunds ?? []).reduce(
                (sum, r) => sum + Number(r.amount_cents || 0),
                0
              );

              const { data: parentPay } = await admin
                .from("booking_payments")
                .select("amount_cents")
                .eq("id", bookingPaymentId)
                .single();

              const payStatus = resolveRefundPaymentStatus(
                sumRefunded,
                parentPay ? Number(parentPay.amount_cents) : null
              );

              await admin
                .from("booking_payments")
                .update({
                  refunded_cents: sumRefunded,
                  status: payStatus,
                  updated_at: new Date().toISOString(),
                })
                .eq("id", bookingPaymentId);
            }
          }

          for (const bookingId of [
            ...new Set(existingRefunds.map((r) => r.booking_id)),
          ]) {
            await recomputeBookingRollup(bookingId);
          }
        } else if (sqPaymentId && mappedStatus === "completed" && amountMoney?.amount) {
          // Refund initiated directly in Square Dashboard. Allocate across
          // every ledger row sharing the payment (group-safe, penny-exact).
          const legs = planGroupDashboardRefund({
            ledgerRows,
            refundCents: Number(amountMoney.amount),
          });

          for (const [index, leg] of legs.entries()) {
            affectedBookingId = leg.bookingId;
            const ledgerRow = ledgerRows.find(
              (r) => r.id === leg.bookingPaymentId
            );
            await admin.from("booking_refunds").upsert(
              {
                booking_id: leg.bookingId,
                booking_payment_id: leg.bookingPaymentId,
                // square_refund_id is UNIQUE: only the first leg carries
                // it; every leg is keyed deterministically for retries.
                square_refund_id: index === 0 ? sqRefundId : null,
                idempotency_key: deterministicUuid(
                  `dashboard-refund:${sqRefundId}:${leg.bookingPaymentId}`
                ),
                currency: amountMoney.currency || ledgerRow?.currency || "CAD",
                amount_cents: leg.amountCents,
                status: "completed",
                reason: refund.reason ? String(refund.reason) : "Square Dashboard refund",
                is_admin_override: true,
              },
              { onConflict: "idempotency_key" }
            );

            const nextRefunded =
              Number(ledgerRow?.refunded_cents || 0) + leg.amountCents;
            await admin
              .from("booking_payments")
              .update({
                refunded_cents: nextRefunded,
                status: resolveRefundPaymentStatus(
                  nextRefunded,
                  ledgerRow ? Number(ledgerRow.amount_cents) : null
                ),
                updated_at: new Date().toISOString(),
              })
              .eq("id", leg.bookingPaymentId);
          }

          for (const bookingId of [...new Set(legs.map((l) => l.bookingId))]) {
            await recomputeBookingRollup(bookingId);
          }
        }

        // Audit #2 A3: completed refund of a voucher purchase voids it.
        if (sqPaymentId && mappedStatus === "completed") {
          await voidVoucherForSquarePayment(
            admin,
            sqPaymentId,
            "Square refund",
            sqRefundId
          );
        }
      }
    } else if (eventType === "dispute.state.updated") {
      const dispute = event.data?.object?.dispute;
      const disputedPayment = dispute?.disputed_payment as
        | { payment_id?: string }
        | undefined;
      if (disputedPayment?.payment_id) {
        // Multi-row: a group payment dispute marks every suite disputed.
        const { data: ledgerRows } = await admin
          .from("booking_payments")
          .select("booking_id")
          .eq("square_payment_id", disputedPayment.payment_id);

        const bookingIds = [
          ...new Set((ledgerRows ?? []).map((r) => r.booking_id)),
        ];
        if (bookingIds.length > 0) {
          affectedBookingId = bookingIds[0];
          await admin
            .from("bookings")
            .update({
              payment_status: "disputed",
              updated_at: new Date().toISOString(),
            })
            .in("id", bookingIds);
        }

        // Audit #2 A3: disputed voucher purchase voids the voucher.
        await voidVoucherForSquarePayment(
          admin,
          disputedPayment.payment_id,
          "Square dispute",
          String(dispute?.id ?? "")
        );
      }
    }

    if (affectedBookingId) {
      revalidatePath("/profile");
      revalidatePath("/admin/dashboard");
      revalidatePath("/admin/bookings");
    }

    await admin
      .from("square_webhook_events")
      .update({ status: "processed" })
      .eq("event_id", eventId);

    return NextResponse.json({ received: true });
  } catch (err) {
    logger.error("Square webhook handler error", { error: err });
    if (claimedEventId && adminClient) {
      try {
        await adminClient
          .from("square_webhook_events")
          .delete()
          .eq("event_id", claimedEventId)
          .eq("status", "received");
      } catch (cleanupErr) {
        logger.error("Webhook claim rollback error", { error: cleanupErr });
      }
    }
    return NextResponse.json(
      { error: "Webhook processing failed." },
      { status: 500 }
    );
  }
}
