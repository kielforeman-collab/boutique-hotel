import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  aggregateGuestCrmProfiles,
  queryGuestCrmProfiles,
} from "../guestCrmUtils.ts";
import type { GuestCrmProfile } from "../../types/crm.ts";

describe("guestCrmUtils", () => {
  it("aggregates stays by normalized email, computes NET lifetime spend (paid - refunded), and determines favorite suite", () => {
    const results = aggregateGuestCrmProfiles({
      todayStr: "2026-12-18",
      profiles: [
        {
          id: "gp-1",
          email: "claire@example.ca",
          full_name: "Claire Tremblay",
          phone: "+1 604 555 0199",
          vip_tier: "vip",
          preferences_notes: "Feather-free pillows; loves 8th floor",
        },
      ],
      bookings: [
        {
          id: "b1",
          confirmation_code: "PS-111111",
          guest_name: "Claire Tremblay",
          guest_email: "CLAIRE@Example.CA",
          room_name: "Harbour View King Suite",
          check_in: "2026-10-10",
          check_out: "2026-10-13",
          nights: 3,
          status: "checked_out",
          amount_paid_cents: 120000,
          amount_refunded_cents: 0,
        },
        {
          id: "b2",
          confirmation_code: "PS-222222",
          guest_name: "Claire Tremblay",
          guest_email: "claire@example.ca",
          room_name: "Harbour View King Suite",
          check_in: "2026-12-22",
          check_out: "2026-12-24",
          nights: 2,
          status: "confirmed",
          amount_paid_cents: 40000,
          amount_refunded_cents: 0,
        },
        {
          id: "b3",
          confirmation_code: "PS-333333",
          guest_name: "Claire Tremblay",
          guest_email: "claire@example.ca",
          room_name: "Courtyard Studio",
          check_in: "2026-11-01",
          check_out: "2026-11-03",
          nights: 2,
          status: "cancelled",
          amount_paid_cents: 50000,
          amount_refunded_cents: 50000, // Full refund -> $0 net spend
        },
        {
          id: "b4",
          confirmation_code: "PS-444444",
          guest_name: "Marcus Lee",
          guest_email: "marcus@example.ca",
          room_name: "Silk Courtyard King",
          check_in: "2026-09-01",
          check_out: "2026-09-03",
          nights: 2,
          status: "checked_out",
          amount_paid_cents: 60000,
          amount_refunded_cents: 10000, // $500 net
        },
        {
          id: "b5",
          confirmation_code: "PS-555555",
          guest_name: "Marcus Lee",
          guest_email: "marcus@example.ca",
          room_name: "Silk Courtyard King",
          check_in: "2026-12-28",
          check_out: "2026-12-30",
          nights: 2,
          status: "confirmed",
          amount_paid_cents: 30000,
          amount_refunded_cents: 0, // +$300 net = $800 total net
        },
      ],
    });

    assert.equal(results.length, 2);

    // Claire is VIP and sorted first
    const claire = results[0];
    assert.equal(claire.email, "claire@example.ca");
    assert.equal(claire.vipTier, "vip");
    assert.equal(claire.completedStays, 1);
    assert.equal(claire.upcomingStays, 1);
    assert.equal(claire.cancelledStays, 1);
    assert.equal(claire.totalNights, 5);
    // Strictly NET spend: 120000 + 40000 + (50000 - 50000) = 160000
    assert.equal(claire.lifetimeNetSpendCents, 160000);
    assert.equal(claire.favoriteSuite, "Harbour View King Suite");
    assert.equal(claire.preferencesNotes, "Feather-free pillows; loves 8th floor");

    // Marcus auto-classified as returning (2 stays) with net spend 80000
    const marcus = results[1];
    assert.equal(marcus.email, "marcus@example.ca");
    assert.equal(marcus.vipTier, "returning");
    assert.equal(marcus.lifetimeNetSpendCents, 80000);
    assert.equal(marcus.favoriteSuite, "Silk Courtyard King");
  });
});

describe("queryGuestCrmProfiles (audit #2 F6 server-side CRM pagination)", () => {
  function guest(
    email: string,
    vipTier: GuestCrmProfile["vipTier"],
    spend = 0
  ): GuestCrmProfile {
    return {
      email,
      profileId: null,
      fullName: email.split("@")[0],
      phone: "",
      vipTier,
      isExplicitTier: false,
      preferencesNotes: "",
      completedStays: 0,
      upcomingStays: 0,
      cancelledStays: 0,
      totalNights: 0,
      lifetimeNetSpendCents: spend,
      favoriteSuite: null,
      lastStayDate: null,
      nextStayDate: null,
      recentBookings: [],
    };
  }

  const guests = [
    guest("vip1@example.ca", "vip", 300000),
    guest("vip2@example.ca", "vip", 260000),
    guest("ret1@example.ca", "returning", 50000),
    guest("std1@example.ca", "standard", 10000),
    guest("std2@example.ca", "standard", 0),
  ];

  it("paginates and clamps the page into range", () => {
    const page1 = queryGuestCrmProfiles(guests, { page: 1, pageSize: 2 });
    assert.equal(page1.pageGuests.length, 2);
    assert.equal(page1.totalMatching, 5);
    assert.equal(page1.totalPages, 3);
    const clamped = queryGuestCrmProfiles(guests, { page: 99, pageSize: 2 });
    assert.equal(clamped.page, 3);
    assert.equal(clamped.pageGuests.length, 1);
    assert.equal(queryGuestCrmProfiles(guests, { page: 0 }).page, 1);
  });

  it("filters by tier and search query server-side", () => {
    const vips = queryGuestCrmProfiles(guests, { tier: "vip" });
    assert.equal(vips.totalMatching, 2);
    const search = queryGuestCrmProfiles(guests, { query: "STD" });
    assert.equal(search.totalMatching, 2);
    const both = queryGuestCrmProfiles(guests, {
      tier: "standard",
      query: "vip",
    });
    assert.equal(both.totalMatching, 0);
    assert.equal(both.totalPages, 1);
  });

  it("computes KPIs over all guests, not the filtered page", () => {
    const res = queryGuestCrmProfiles(guests, { tier: "vip", pageSize: 1 });
    assert.equal(res.kpis.totalGuests, 5);
    assert.equal(res.kpis.vipCount, 2);
    assert.equal(res.kpis.returningCount, 1);
    assert.equal(res.kpis.standardCount, 2);
    assert.equal(res.kpis.totalNetSpendCents, 620000);
  });
});
