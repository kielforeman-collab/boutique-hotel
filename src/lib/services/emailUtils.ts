import type { PricingLineItem } from "../types/payments.ts";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export function escapeEmailHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatMoney(cents: number, currency: string): string {
  const amount = (Number(cents || 0) / 100).toFixed(2);
  const code = (currency || "CAD").toUpperCase();
  return `${code} $${amount}`;
}

function formatHourLabel(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${period}`;
}

function wrapEditorialShell(params: {
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  bodyHtml: string;
}): string {
  const safeName = escapeEmailHtml(params.hotelName);
  const safeAddress = escapeEmailHtml(params.hotelAddress);
  const safePhone = escapeEmailHtml(params.hotelPhone);
  const safeEmail = escapeEmailHtml(params.hotelEmail);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeEmailHtml(params.heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#F4F6F5;color:#191C1C;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <span style="display:none!important;opacity:0;color:transparent;height:0;width:0;">${escapeEmailHtml(params.preheader)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#F4F6F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#FFFFFF;border:1px solid #C4C6CD;border-radius:8px;overflow:hidden;">
          <tr>
            <td style="background-color:#0D1E34;padding:28px 32px;color:#FFFFFF;">
              <div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#FFDAD2;margin-bottom:6px;">${escapeEmailHtml(params.eyebrow)}</div>
              <div style="font-size:24px;font-weight:600;letter-spacing:-0.4px;">${safeName}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 16px 0;font-size:22px;line-height:28px;color:#0D1E34;font-weight:600;">${escapeEmailHtml(params.heading)}</h1>
              ${params.bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#2E3131;padding:24px 32px;color:#EFF1F0;font-size:12px;line-height:18px;">
              <div style="font-weight:600;margin-bottom:4px;">${safeName}</div>
              <div>${safeAddress}</div>
              <div style="margin-top:4px;">${safePhone} &middot; ${safeEmail}</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface BookingEmailContext {
  hotelName: string;
  hotelAddress: string;
  hotelPhone: string;
  hotelEmail: string;
  checkinHour: number;
  checkoutHour: number;
  freeCancellationHours: number;
  confirmationCode: string;
  guestName: string;
  suiteName: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  currency: string;
  totalCents: number;
  paidCents: number;
  discountCents?: number;
  promoCode?: string | null;
  specialRequests?: string;
  estimatedArrivalTime?: string;
  lineItems?: PricingLineItem[];
  manageUrl: string;
  folioUrl: string;
}

export function buildBookingConfirmedEmail(
  ctx: BookingEmailContext
): RenderedEmail {
  const remainingCents = Math.max(0, ctx.totalCents - ctx.paidCents);
  const safeGuest = escapeEmailHtml(ctx.guestName || "Guest");
  const safeSuite = escapeEmailHtml(ctx.suiteName);
  const safeCode = escapeEmailHtml(ctx.confirmationCode);

  const lineRows = (ctx.lineItems ?? [])
    .map(
      (item) => `<tr>
        <td style="padding:6px 0;font-size:13px;color:#44474D;border-bottom:1px solid #EFF1F0;">${escapeEmailHtml(item.name)}</td>
        <td align="right" style="padding:6px 0;font-size:13px;color:#191C1C;font-weight:600;border-bottom:1px solid #EFF1F0;">${escapeEmailHtml(formatMoney(item.amountCents, ctx.currency))}</td>
      </tr>`
    )
    .join("");

  const promoRow =
    ctx.promoCode && (ctx.discountCents ?? 0) > 0
      ? `<tr>
          <td style="padding:6px 0;font-size:13px;color:#047857;">Promo Applied (${escapeEmailHtml(ctx.promoCode)})</td>
          <td align="right" style="padding:6px 0;font-size:13px;color:#047857;font-weight:600;">-${escapeEmailHtml(formatMoney(ctx.discountCents ?? 0, ctx.currency))}</td>
        </tr>`
      : "";

  const requestsBlock = ctx.specialRequests
    ? `<div style="margin-top:16px;padding:12px 16px;background-color:#F4F6F5;border:1px solid #C4C6CD;border-radius:6px;font-size:13px;color:#44474D;">
        <strong style="color:#0D1E34;">Special Requests:</strong> ${escapeEmailHtml(ctx.specialRequests)}
      </div>`
    : "";

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:15px;line-height:24px;color:#44474D;">
      Dear ${safeGuest}, thank you for reserving directly with ${escapeEmailHtml(ctx.hotelName)}. Your suite is confirmed and we look forward to welcoming you.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFF1F0;border:1px solid #C4C6CD;border-radius:6px;margin-bottom:20px;">
      <tr>
        <td style="padding:16px 20px;">
          <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#A43C22;margin-bottom:4px;">Confirmation Code</div>
          <div style="font-size:24px;font-weight:700;letter-spacing:2px;color:#0D1E34;font-family:monospace;">${safeCode}</div>
        </td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;font-size:14px;">
      <tr>
        <td style="padding:6px 0;color:#44474D;">Suite</td>
        <td align="right" style="padding:6px 0;color:#0D1E34;font-weight:600;">${safeSuite}</td>
      </tr>
      <tr>
        <td style="padding:6px 0;color:#44474D;">Check-In</td>
        <td align="right" style="padding:6px 0;color:#191C1C;font-weight:600;">${escapeEmailHtml(ctx.checkIn)} (from ${escapeEmailHtml(formatHourLabel(ctx.checkinHour))})</td>
      </tr>
      <tr>
        <td style="padding:6px 0;color:#44474D;">Check-Out</td>
        <td align="right" style="padding:6px 0;color:#191C1C;font-weight:600;">${escapeEmailHtml(ctx.checkOut)} (by ${escapeEmailHtml(formatHourLabel(ctx.checkoutHour))})</td>
      </tr>
      <tr>
        <td style="padding:6px 0;color:#44474D;">Stay Length</td>
        <td align="right" style="padding:6px 0;color:#191C1C;font-weight:600;">${ctx.nights} ${ctx.nights === 1 ? "Night" : "Nights"}</td>
      </tr>
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #C4C6CD;padding-top:12px;margin-bottom:20px;">
      ${lineRows}
      ${promoRow}
      <tr>
        <td style="padding:10px 0 4px 0;font-size:14px;font-weight:700;color:#0D1E34;">Stay Total</td>
        <td align="right" style="padding:10px 0 4px 0;font-size:14px;font-weight:700;color:#0D1E34;">${escapeEmailHtml(formatMoney(ctx.totalCents, ctx.currency))}</td>
      </tr>
      <tr>
        <td style="padding:4px 0;font-size:13px;color:#047857;font-weight:600;">Amount Paid</td>
        <td align="right" style="padding:4px 0;font-size:13px;color:#047857;font-weight:600;">${escapeEmailHtml(formatMoney(ctx.paidCents, ctx.currency))}</td>
      </tr>
      ${
        remainingCents > 0
          ? `<tr>
              <td style="padding:4px 0;font-size:13px;color:#A43C22;font-weight:600;">Remaining Balance</td>
              <td align="right" style="padding:4px 0;font-size:13px;color:#A43C22;font-weight:600;">${escapeEmailHtml(formatMoney(remainingCents, ctx.currency))}</td>
            </tr>`
          : ""
      }
    </table>
    ${requestsBlock}
    <div style="margin-top:24px;">
      <a href="${escapeEmailHtml(ctx.manageUrl)}" style="display:inline-block;background-color:#0D1E34;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:9999px;font-size:14px;font-weight:600;margin-right:10px;margin-bottom:10px;">Manage Reservation</a>
      <a href="${escapeEmailHtml(ctx.folioUrl)}" style="display:inline-block;background-color:#EFF1F0;color:#0D1E34;border:1px solid #C4C6CD;text-decoration:none;padding:11px 22px;border-radius:9999px;font-size:14px;font-weight:600;margin-bottom:10px;">View Tax Invoice / Folio</a>
    </div>
    <p style="margin:20px 0 0 0;font-size:12px;line-height:18px;color:#75777E;">
      Complimentary cancellation is available up to ${ctx.freeCancellationHours} hours prior to check-in.
    </p>
  `;

  const subject = `Reservation Confirmed: ${ctx.confirmationCode} — ${ctx.suiteName}`;
  const html = wrapEditorialShell({
    hotelName: ctx.hotelName,
    hotelAddress: ctx.hotelAddress,
    hotelPhone: ctx.hotelPhone,
    hotelEmail: ctx.hotelEmail,
    preheader: `Confirmation ${ctx.confirmationCode} for ${ctx.suiteName} (${ctx.checkIn} to ${ctx.checkOut}).`,
    eyebrow: "Reservation Confirmation",
    heading: `Your stay at ${ctx.hotelName} is confirmed`,
    bodyHtml,
  });

  const text = [
    `${ctx.hotelName} — Reservation Confirmed`,
    `Confirmation Code: ${ctx.confirmationCode}`,
    `Guest: ${ctx.guestName}`,
    `Suite: ${ctx.suiteName}`,
    `Check-In: ${ctx.checkIn} (${formatHourLabel(ctx.checkinHour)})`,
    `Check-Out: ${ctx.checkOut} (${formatHourLabel(ctx.checkoutHour)})`,
    `Stay Total: ${formatMoney(ctx.totalCents, ctx.currency)}`,
    `Paid: ${formatMoney(ctx.paidCents, ctx.currency)}`,
    remainingCents > 0
      ? `Remaining Balance: ${formatMoney(remainingCents, ctx.currency)}`
      : "Paid in full",
    `Manage Reservation: ${ctx.manageUrl}`,
    `Tax Invoice / Folio: ${ctx.folioUrl}`,
  ].join("\n");

  return { subject, html, text };
}

export function buildBookingCancelledEmail(
  ctx: BookingEmailContext & {
    refundedCents: number;
    retainedDepositCents: number;
  }
): RenderedEmail {
  const safeGuest = escapeEmailHtml(ctx.guestName || "Guest");
  const safeCode = escapeEmailHtml(ctx.confirmationCode);

  const bodyHtml = `
    <p style="margin:0 0 18px 0;font-size:15px;line-height:24px;color:#44474D;">
      Dear ${safeGuest}, your reservation <strong>${safeCode}</strong> for <strong>${escapeEmailHtml(ctx.suiteName)}</strong> (${escapeEmailHtml(ctx.checkIn)} to ${escapeEmailHtml(ctx.checkOut)}) has been cancelled.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#EFF1F0;border:1px solid #C4C6CD;border-radius:6px;margin-bottom:20px;font-size:14px;">
      <tr>
        <td style="padding:14px 18px;color:#44474D;">Refund Issued to Original Card</td>
        <td align="right" style="padding:14px 18px;color:#047857;font-weight:700;">${escapeEmailHtml(formatMoney(ctx.refundedCents, ctx.currency))}</td>
      </tr>
      ${
        ctx.retainedDepositCents > 0
          ? `<tr>
              <td style="padding:0 18px 14px 18px;color:#44474D;">Retained Deposit (within ${ctx.freeCancellationHours}h window)</td>
              <td align="right" style="padding:0 18px 14px 18px;color:#A43C22;font-weight:600;">${escapeEmailHtml(formatMoney(ctx.retainedDepositCents, ctx.currency))}</td>
            </tr>`
          : ""
      }
    </table>
    <p style="margin:0 0 20px 0;font-size:13px;line-height:20px;color:#44474D;">
      Refunds initiated via Square typically appear on your card statement within 3–5 business days. You may access your final receipt folio below.
    </p>
    <a href="${escapeEmailHtml(ctx.folioUrl)}" style="display:inline-block;background-color:#0D1E34;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:9999px;font-size:14px;font-weight:600;">View Final Folio</a>
  `;

  const subject = `Reservation Cancelled: ${ctx.confirmationCode} — ${ctx.hotelName}`;
  const html = wrapEditorialShell({
    hotelName: ctx.hotelName,
    hotelAddress: ctx.hotelAddress,
    hotelPhone: ctx.hotelPhone,
    hotelEmail: ctx.hotelEmail,
    preheader: `Cancellation confirmation for reservation ${ctx.confirmationCode}.`,
    eyebrow: "Cancellation Notice",
    heading: `Reservation ${ctx.confirmationCode} cancelled`,
    bodyHtml,
  });

  const text = [
    `${ctx.hotelName} — Reservation Cancelled`,
    `Confirmation Code: ${ctx.confirmationCode}`,
    `Suite: ${ctx.suiteName} (${ctx.checkIn} to ${ctx.checkOut})`,
    `Refund Issued: ${formatMoney(ctx.refundedCents, ctx.currency)}`,
    ctx.retainedDepositCents > 0
      ? `Retained Deposit: ${formatMoney(ctx.retainedDepositCents, ctx.currency)}`
      : "",
    `Final Folio: ${ctx.folioUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

export function buildPreArrivalEmail(ctx: BookingEmailContext): RenderedEmail {
  const safeGuest = escapeEmailHtml(ctx.guestName || "Guest");
  const etaNote = ctx.estimatedArrivalTime
    ? `We have your estimated arrival noted as <strong>${escapeEmailHtml(ctx.estimatedArrivalTime)}</strong>.`
    : `Standard check-in opens at <strong>${escapeEmailHtml(formatHourLabel(ctx.checkinHour))}</strong>.`;

  const bodyHtml = `
    <p style="margin:0 0 16px 0;font-size:15px;line-height:24px;color:#44474D;">
      Dear ${safeGuest}, we are preparing <strong>${escapeEmailHtml(ctx.suiteName)}</strong> for your upcoming arrival on <strong>${escapeEmailHtml(ctx.checkIn)}</strong>.
    </p>
    <p style="margin:0 0 18px 0;font-size:14px;line-height:22px;color:#44474D;">
      ${etaNote} Our front desk is located at <strong>${escapeEmailHtml(ctx.hotelAddress)}</strong>—just steps from Dr. Sun Yat-Sen Classical Chinese Garden and Keefer Street.
    </p>
    <div style="margin-top:20px;">
      <a href="${escapeEmailHtml(ctx.manageUrl)}" style="display:inline-block;background-color:#0D1E34;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:9999px;font-size:14px;font-weight:600;margin-right:10px;">Manage Stay &amp; Balance</a>
      <a href="${escapeEmailHtml(ctx.folioUrl)}" style="display:inline-block;background-color:#EFF1F0;color:#0D1E34;border:1px solid #C4C6CD;text-decoration:none;padding:11px 22px;border-radius:9999px;font-size:14px;font-weight:600;">View Folio</a>
    </div>
  `;

  const subject = `Preparing for Your Arrival: ${ctx.suiteName} (${ctx.confirmationCode})`;
  const html = wrapEditorialShell({
    hotelName: ctx.hotelName,
    hotelAddress: ctx.hotelAddress,
    hotelPhone: ctx.hotelPhone,
    hotelEmail: ctx.hotelEmail,
    preheader: `Arrival details for your stay at ${ctx.hotelName} starting ${ctx.checkIn}.`,
    eyebrow: "Pre-Arrival Concierge",
    heading: `We look forward to welcoming you`,
    bodyHtml,
  });

  const text = [
    `${ctx.hotelName} — Pre-Arrival Concierge`,
    `Confirmation Code: ${ctx.confirmationCode}`,
    `Suite: ${ctx.suiteName}`,
    `Check-In: ${ctx.checkIn} (from ${formatHourLabel(ctx.checkinHour)})`,
    `Address: ${ctx.hotelAddress}`,
    `Manage Stay: ${ctx.manageUrl}`,
  ].join("\n");

  return { subject, html, text };
}
