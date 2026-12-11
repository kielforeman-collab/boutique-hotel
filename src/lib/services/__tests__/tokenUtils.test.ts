import { describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  signGuestBookingTokenWithSecret,
  signWaitlistUnsubscribeTokenWithSecret,
  verifyGuestBookingTokenWithSecret,
  verifyWaitlistUnsubscribeTokenWithSecret,
} from "../tokenUtils.ts";

const SECRET = crypto.createHash("sha256").update("test-secret").digest();
const OTHER_SECRET = crypto.createHash("sha256").update("other-secret").digest();
const WAITLIST_ID = "11111111-1111-4111-8111-111111111111";
const BOOKING_ID = "22222222-2222-4222-8222-222222222222";
const EMAIL = "Guest@Example.CA";

describe("tokenUtils B8 waitlist unsubscribe tokens", () => {
  it("B8: signs and verifies an unsubscribe token for its entry + email", () => {
    const token = signWaitlistUnsubscribeTokenWithSecret(SECRET, {
      waitlistId: WAITLIST_ID,
      guestEmail: EMAIL,
    });
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        token,
        waitlistId: WAITLIST_ID,
        guestEmail: "guest@example.ca",
      }),
      true
    );
  });

  it("B8: rejects wrong entry, wrong email, wrong secret, and tampering", () => {
    const token = signWaitlistUnsubscribeTokenWithSecret(SECRET, {
      waitlistId: WAITLIST_ID,
      guestEmail: EMAIL,
    });
    const base = { token, waitlistId: WAITLIST_ID, guestEmail: EMAIL };
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        ...base,
        waitlistId: BOOKING_ID,
      }),
      false
    );
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        ...base,
        guestEmail: "someone-else@example.ca",
      }),
      false
    );
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(OTHER_SECRET, base),
      false
    );
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        ...base,
        token: `${token}x`,
      }),
      false
    );
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, { ...base, token: null }),
      false
    );
  });

  it("B8: domain separation — guest token never verifies as unsubscribe and vice versa", () => {
    const exp = Date.now() + 60_000;
    const guestToken = signGuestBookingTokenWithSecret(SECRET, {
      bookingId: WAITLIST_ID,
      guestEmail: EMAIL,
      exp,
    });
    const unsubscribeToken = signWaitlistUnsubscribeTokenWithSecret(SECRET, {
      waitlistId: BOOKING_ID,
      guestEmail: EMAIL,
    });

    // Guest token (even scoped to the same id/email) is not an unsubscribe token.
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        token: guestToken,
        waitlistId: WAITLIST_ID,
        guestEmail: EMAIL,
      }),
      false
    );
    // Unsubscribe token is not a guest booking token.
    assert.equal(
      verifyGuestBookingTokenWithSecret(SECRET, {
        token: unsubscribeToken,
        bookingId: BOOKING_ID,
        guestEmail: EMAIL,
      }),
      false
    );
    // Sanity: each still verifies in its own domain.
    assert.equal(
      verifyGuestBookingTokenWithSecret(SECRET, {
        token: guestToken,
        bookingId: WAITLIST_ID,
        guestEmail: EMAIL,
      }),
      true
    );
    assert.equal(
      verifyWaitlistUnsubscribeTokenWithSecret(SECRET, {
        token: unsubscribeToken,
        waitlistId: BOOKING_ID,
        guestEmail: EMAIL,
      }),
      true
    );
  });

  it("guest booking tokens still expire", () => {
    const token = signGuestBookingTokenWithSecret(SECRET, {
      bookingId: BOOKING_ID,
      guestEmail: EMAIL,
      exp: 1_000,
    });
    assert.equal(
      verifyGuestBookingTokenWithSecret(SECRET, {
        token,
        bookingId: BOOKING_ID,
        guestEmail: EMAIL,
        nowMs: 2_000,
      }),
      false
    );
  });
});
