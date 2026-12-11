import { addIsoDays } from "./calendarUtils.ts";
import { allocateGroupPaymentCents } from "./paymentUtils.ts";
import { splitInclusiveTotalCents } from "./pricing.ts";
import {
  applyRatePlanAdjustment,
  type RatePlanKey,
} from "./ratePlanUtils.ts";
import type {
  PaymentPlan,
  PricingLineItem,
  PublicHotelSettings,
  StayPricingBreakdown,
} from "../types/payments.ts";
import type {
  DynamicPricingSummary,
  NightlyRateDetail,
  PromoCodeRecord,
  RateRuleRecord,
  SelectedAddonSnapshot,
  StayAddonRecord,
} from "../types/revenue.ts";

const MIN_NIGHTLY_CENTS = 1000; // $10.00 safety floor

function getUtcDayOfWeek(isoDate: string): number {
  const dt = new Date(`${isoDate}T12:00:00Z`);
  return dt.getUTCDay(); // 0=Sun..6=Sat
}

function dateWithinRule(isoDate: string, rule: RateRuleRecord): boolean {
  if (rule.start_date && isoDate < rule.start_date) return false;
  if (rule.end_date && isoDate > rule.end_date) return false;
  return true;
}

/**
 * Evaluates active seasonal overrides, weekend multipliers, and length-of-stay
 * discounts night-by-night across [checkIn, checkIn + nights).
 */
export function computeDynamicNightlyRates(params: {
  baseNightlyCents: number;
  roomId: string;
  checkIn: string;
  nights: number;
  rateRules: RateRuleRecord[];
}): {
  nightlyRates: NightlyRateDetail[];
  accommodationGrossCents: number;
  appliedRuleNames: string[];
  firstNightCents: number;
} {
  const safeBase = Math.max(MIN_NIGHTLY_CENTS, Math.round(params.baseNightlyCents));
  const safeNights = Math.max(1, Math.round(params.nights));

  const applicableRules = params.rateRules
    .filter(
      (r) =>
        r.is_active &&
        (r.room_id === null || r.room_id === params.roomId) &&
        safeNights >= Math.max(1, r.min_nights || 1)
    )
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));

  const nightlyRates: NightlyRateDetail[] = [];
  const appliedSet = new Set<string>();

  for (let i = 0; i < safeNights; i++) {
    const date = addIsoDays(params.checkIn, i);
    const dow = getUtcDayOfWeek(date);
    let currentCents = safeBase;
    const nightRuleNames: string[] = [];

    // 1. Seasonal override (highest priority matching override wins)
    const seasonalOverride = applicableRules.find(
      (r) =>
        r.rule_type === "seasonal" &&
        r.adjustment_type === "override_cents" &&
        dateWithinRule(date, r)
    );
    if (seasonalOverride && seasonalOverride.adjustment_value > 0) {
      currentCents = seasonalOverride.adjustment_value;
      nightRuleNames.push(seasonalOverride.name);
      appliedSet.add(seasonalOverride.name);
    }

    // 2. Seasonal percent / fixed adjustments
    for (const r of applicableRules) {
      if (
        r.rule_type !== "seasonal" ||
        r.adjustment_type === "override_cents" ||
        !dateWithinRule(date, r)
      ) {
        continue;
      }
      if (r.adjustment_type === "percent") {
        currentCents = Math.round(currentCents * (1 + r.adjustment_value / 100));
      } else if (r.adjustment_type === "fixed_cents") {
        currentCents += r.adjustment_value;
      }
      nightRuleNames.push(r.name);
      appliedSet.add(r.name);
    }

    // 3. Weekend / day-of-week rules
    for (const r of applicableRules) {
      if (r.rule_type !== "weekend") continue;
      if (!dateWithinRule(date, r)) continue;
      const days =
        Array.isArray(r.days_of_week) && r.days_of_week.length > 0
          ? r.days_of_week
          : [5, 6]; // Fri & Sat nights by default
      if (!days.includes(dow)) continue;

      if (r.adjustment_type === "override_cents" && r.adjustment_value > 0) {
        currentCents = r.adjustment_value;
      } else if (r.adjustment_type === "percent") {
        currentCents = Math.round(currentCents * (1 + r.adjustment_value / 100));
      } else if (r.adjustment_type === "fixed_cents") {
        currentCents += r.adjustment_value;
      }
      nightRuleNames.push(r.name);
      appliedSet.add(r.name);
    }

    // 4. Length-of-stay discounts (e.g. 4+ nights -10%)
    for (const r of applicableRules) {
      if (r.rule_type !== "los_discount") continue;
      if (!dateWithinRule(date, r)) continue;
      if (r.adjustment_type === "percent") {
        const pct = r.adjustment_value > 0 ? -r.adjustment_value : r.adjustment_value;
        currentCents = Math.round(currentCents * (1 + pct / 100));
      } else if (r.adjustment_type === "fixed_cents") {
        const delta = r.adjustment_value > 0 ? -r.adjustment_value : r.adjustment_value;
        currentCents += delta;
      }
      nightRuleNames.push(r.name);
      appliedSet.add(r.name);
    }

    const finalCents = Math.max(MIN_NIGHTLY_CENTS, Math.round(currentCents));
    nightlyRates.push({
      date,
      baseCents: safeBase,
      finalCents,
      appliedRules: nightRuleNames,
    });
  }

  const accommodationGrossCents = nightlyRates.reduce(
    (sum, n) => sum + n.finalCents,
    0
  );

  return {
    nightlyRates,
    accommodationGrossCents,
    appliedRuleNames: Array.from(appliedSet),
    firstNightCents: nightlyRates[0]?.finalCents ?? safeBase,
  };
}

/**
 * Validates and computes the discount for a promo code against a stay.
 */
export function evaluatePromoCode(params: {
  inputCode?: string | null;
  promo: PromoCodeRecord | null;
  checkIn: string;
  nights: number;
  accommodationGrossCents: number;
  todayIso?: string;
}): {
  appliedCode: string | null;
  label: string | null;
  discountCents: number;
  error: string | null;
} {
  const cleaned = (params.inputCode || "").trim().toUpperCase();
  if (!cleaned) {
    return { appliedCode: null, label: null, discountCents: 0, error: null };
  }

  const promo = params.promo;
  if (!promo || !promo.is_active) {
    return {
      appliedCode: null,
      label: null,
      discountCents: 0,
      error: `Promo code "${cleaned}" is invalid or no longer active.`,
    };
  }

  const referenceDate = params.checkIn || params.todayIso || new Date().toISOString().slice(0, 10);
  if (promo.valid_from && referenceDate < promo.valid_from) {
    return {
      appliedCode: null,
      label: null,
      discountCents: 0,
      error: `Promo code "${promo.code}" is valid starting ${promo.valid_from}.`,
    };
  }
  if (promo.valid_to && referenceDate > promo.valid_to) {
    return {
      appliedCode: null,
      label: null,
      discountCents: 0,
      error: `Promo code "${promo.code}" expired on ${promo.valid_to}.`,
    };
  }

  if (params.nights < Math.max(1, promo.min_nights || 1)) {
    return {
      appliedCode: null,
      label: null,
      discountCents: 0,
      error: `Promo code "${promo.code}" requires a minimum stay of ${promo.min_nights} nights.`,
    };
  }

  if (promo.max_uses !== null && promo.times_used >= promo.max_uses) {
    return {
      appliedCode: null,
      label: null,
      discountCents: 0,
      error: `Promo code "${promo.code}" has reached its redemption limit.`,
    };
  }

  const maxAllowedDiscount = Math.max(0, params.accommodationGrossCents - MIN_NIGHTLY_CENTS);
  let rawDiscount = 0;
  let label = promo.code;

  if (promo.discount_type === "percent") {
    const safePct = Math.min(80, Math.max(1, promo.discount_value));
    rawDiscount = Math.round((params.accommodationGrossCents * safePct) / 100);
    label = `${promo.code} (${safePct}% off)`;
  } else {
    rawDiscount = Math.max(0, promo.discount_value);
    label = `${promo.code} (-CA$${(rawDiscount / 100).toFixed(2)})`;
  }

  const discountCents = Math.min(maxAllowedDiscount, rawDiscount);
  return {
    appliedCode: promo.code,
    label,
    discountCents,
    error: null,
  };
}

/**
 * Computes authoritative totals for guest-selected checkout add-ons.
 */
export function computeAddonsTotal(params: {
  selectedAddonIds: string[];
  catalog: StayAddonRecord[];
  nights: number;
}): {
  addonsCents: number;
  selectedAddons: SelectedAddonSnapshot[];
} {
  const safeNights = Math.max(1, Math.round(params.nights));
  const uniqueIds = Array.from(new Set(params.selectedAddonIds.filter(Boolean)));
  const catalogMap = new Map(
    params.catalog.filter((a) => a.is_active).map((a) => [a.id, a])
  );

  const selectedAddons: SelectedAddonSnapshot[] = [];
  for (const id of uniqueIds) {
    const item = catalogMap.get(id);
    if (!item) continue;
    const quantity = item.pricing_mode === "per_night" ? safeNights : 1;
    const total_cents = Math.max(0, Math.round(item.price_cents)) * quantity;
    selectedAddons.push({
      id: item.id,
      name: item.name,
      pricing_mode: item.pricing_mode,
      unit_price_cents: item.price_cents,
      quantity,
      total_cents,
    });
  }

  const addonsCents = selectedAddons.reduce((sum, a) => sum + a.total_cents, 0);
  return { addonsCents, selectedAddons };
}

/**
 * End-to-end dynamic stay pricing calculator combining:
 * - Seasonal, weekend, and length-of-stay rate rules
 * - Promo code discounts
 * - Per-stay & per-night checkout add-ons
 * - Tax-inclusive CAD line item splitting with zero penny-rounding drift
 */
export function calculateDynamicStayPricing(params: {
  baseNightlyDollars: number;
  roomId: string;
  checkIn: string;
  nights: number;
  paymentPlan: PaymentPlan;
  ratePlan?: RatePlanKey | string | null;
  settings: Pick<
    PublicHotelSettings,
    | "currency"
    | "tax_and_fee_items"
    | "require_one_night_deposit"
    | "allow_full_payment_at_checkout"
  >;
  rateRules: RateRuleRecord[];
  inputPromoCode?: string | null;
  promoRecord?: PromoCodeRecord | null;
  /**
   * Audit #2 B3: pre-allocated share of a group fixed-amount promo.
   * When set, replaces the per-suite fixed discount from evaluatePromoCode
   * (validation, applied code, and label still come from evaluatePromoCode).
   * Caller must cap it at adjustedGrossCents - MIN_NIGHTLY_CENTS.
   */
  promoDiscountOverrideCents?: number | null;
  selectedAddonIds?: string[];
  addonCatalog?: StayAddonRecord[];
}): {
  pricing: StayPricingBreakdown;
  dynamic: DynamicPricingSummary;
} {
  const safeNights = Math.max(1, Math.round(params.nights));
  const baseNightlyCents = Math.max(
    MIN_NIGHTLY_CENTS,
    Math.round(params.baseNightlyDollars * 100)
  );

  const dynamicRates = computeDynamicNightlyRates({
    baseNightlyCents,
    roomId: params.roomId,
    checkIn: params.checkIn,
    nights: safeNights,
    rateRules: params.rateRules,
  });

  const ratePlanEval = applyRatePlanAdjustment({
    accommodationGrossCents: dynamicRates.accommodationGrossCents,
    nights: safeNights,
    ratePlan: params.ratePlan,
  });

  const promoResult = evaluatePromoCode({
    inputCode: params.inputPromoCode,
    promo: params.promoRecord ?? null,
    checkIn: params.checkIn,
    nights: safeNights,
    accommodationGrossCents: ratePlanEval.adjustedGrossCents,
  });

  // Audit #2 B3: group fixed-amount promos allocate one discount across
  // suites; the override is that suite's penny-exact share.
  const promoDiscountCents =
    params.promoDiscountOverrideCents !== null &&
    params.promoDiscountOverrideCents !== undefined &&
    promoResult.appliedCode
      ? Math.min(
          Math.max(0, Math.round(params.promoDiscountOverrideCents)),
          Math.max(0, ratePlanEval.adjustedGrossCents - MIN_NIGHTLY_CENTS)
        )
      : promoResult.discountCents;

  const addonsResult = computeAddonsTotal({
    selectedAddonIds: params.selectedAddonIds ?? [],
    catalog: params.addonCatalog ?? [],
    nights: safeNights,
  });

  const accommodationNetCents = Math.max(
    MIN_NIGHTLY_CENTS,
    ratePlanEval.adjustedGrossCents - promoDiscountCents
  );
  const totalCents = accommodationNetCents + addonsResult.addonsCents;

  // Deposit = 1st night net of rate plan & promo adjustments (capped to totalCents)
  const adjustedFirstNightCents =
    dynamicRates.accommodationGrossCents > 0
      ? Math.round(
          (dynamicRates.firstNightCents / dynamicRates.accommodationGrossCents) *
            accommodationNetCents
        )
      : Math.round(accommodationNetCents / safeNights);
  const depositCents = Math.min(
    totalCents,
    Math.max(MIN_NIGHTLY_CENTS, adjustedFirstNightCents)
  );

  let effectivePlan: PaymentPlan = params.paymentPlan;
  if (ratePlanEval.plan.requiresFullPayment) {
    effectivePlan = "full";
  } else if (safeNights === 1) {
    effectivePlan = "full";
  } else if (!params.settings.allow_full_payment_at_checkout) {
    effectivePlan = "deposit";
  } else if (!params.settings.require_one_night_deposit) {
    effectivePlan = "full";
  }

  const chargeNowCents = effectivePlan === "full" ? totalCents : depositCents;
  const remainingBalanceCents = Math.max(0, totalCents - chargeNowCents);

  // Split tax-inclusive stay total into exact room + add-on + tax/fee line items
  const planSuffix =
    ratePlanEval.plan.key !== "flexible"
      ? ` · ${ratePlanEval.plan.label}`
      : "";
  const promoSuffix = promoResult.appliedCode
    ? ` · Promo ${promoResult.appliedCode}`
    : "";
  const stayLabel = `Accommodation (${safeNights} ${safeNights === 1 ? "Night" : "Nights"}${planSuffix}${promoSuffix})`;

  const roomSplit = splitInclusiveTotalCents(
    accommodationNetCents,
    params.settings.tax_and_fee_items,
    stayLabel
  );

  const addonLineItems: PricingLineItem[] = addonsResult.selectedAddons.map(
    (a) => ({
      id: `addon-${a.id}`,
      name:
        a.pricing_mode === "per_night"
          ? `${a.name} (${a.quantity} nights)`
          : a.name,
      kind: "fee",
      amountCents: a.total_cents,
    })
  );

  const stayLineItems: PricingLineItem[] = [
    ...roomSplit.lineItems,
    ...addonLineItems,
  ];

  const chargeNowLineItems: PricingLineItem[] =
    effectivePlan === "full"
      ? stayLineItems
      : splitInclusiveTotalCents(
          chargeNowCents,
          params.settings.tax_and_fee_items,
          "1-Night Stay Deposit"
        ).lineItems;

  const avgNightlyCents = Math.round(accommodationNetCents / safeNights);

  return {
    pricing: {
      currency: params.settings.currency || "CAD",
      nights: safeNights,
      nightlyRateCents: avgNightlyCents,
      subtotalCents: roomSplit.subtotalCents,
      taxCents: roomSplit.taxCents,
      feeCents: roomSplit.feeCents + addonsResult.addonsCents,
      totalCents,
      depositCents,
      paymentPlan: effectivePlan,
      chargeNowCents,
      remainingBalanceCents,
      stayLineItems,
      chargeNowLineItems,
    },
    dynamic: {
      nightlyRates: dynamicRates.nightlyRates,
      appliedRateRules: dynamicRates.appliedRuleNames,
      accommodationGrossCents: dynamicRates.accommodationGrossCents,
      adjustedGrossCents: ratePlanEval.adjustedGrossCents,
      ratePlan: ratePlanEval.plan.key,
      ratePlanLabel: ratePlanEval.plan.label,
      ratePlanAdjustmentCents: ratePlanEval.adjustmentCents,
      promoCode: promoResult.appliedCode,
      promoLabel: promoResult.label,
      promoError: promoResult.error,
      discountCents: promoDiscountCents,
      addonsCents: addonsResult.addonsCents,
      selectedAddons: addonsResult.selectedAddons,
    },
  };
}

/**
 * Audit #2 B3 (D1): allocate ONE fixed-amount promo discount across the
 * suites of a group order, penny-exact, proportional to each suite's
 * adjusted gross. No suite's share may exceed its own cap
 * (adjustedGross - MIN_NIGHTLY_CENTS, mirroring evaluatePromoCode), so a
 * small suite in a skewed group clamps and the remainder redistributes
 * to the other suites. SUM(result) === min(discountValueCents, SUM(caps)).
 */
export function allocateFixedPromoDiscountCents(params: {
  discountValueCents: number;
  suiteAdjustedGrossCents: number[];
}): number[] {
  const grosses = params.suiteAdjustedGrossCents.map((g) =>
    Math.max(0, Math.round(g))
  );
  const caps = grosses.map((g) => Math.max(0, g - MIN_NIGHTLY_CENTS));
  const totalCap = caps.reduce((sum, c) => sum + c, 0);
  let remaining = Math.min(
    Math.max(0, Math.round(params.discountValueCents)),
    totalCap
  );

  const allocations = grosses.map(() => 0);
  let open = grosses
    .map((gross, index) => ({ index, gross }))
    .filter(({ index }) => caps[index] > 0);

  // Capped proportional allocation: allocate among open suites, clamp any
  // suite over its cap, redistribute the excess among the rest. Each pass
  // either finishes or closes at least one suite, so this terminates.
  while (remaining > 0 && open.length > 0) {
    const shares = allocateGroupPaymentCents(
      open.map(({ index, gross }) => ({ id: String(index), dueCents: gross })),
      remaining
    );
    let redistributed = 0;
    const stillOpen: typeof open = [];
    for (const [i, { index }] of open.entries()) {
      const room = caps[index] - allocations[index];
      const share = shares[i].allocatedCents;
      if (share >= room) {
        allocations[index] += room;
        redistributed += share - room;
      } else {
        allocations[index] += share;
        stillOpen.push(open[i]);
      }
    }
    if (redistributed === 0) break;
    remaining = redistributed;
    open = stillOpen;
  }

  return allocations;
}

export type GroupSuitePricingParams = Parameters<
  typeof calculateDynamicStayPricing
>[0];

/**
 * Audit #2 B3 (D1): price every suite of a group order with promo
 * semantics applied once per order. Percentage promos price per suite as
 * before (sum is the same percentage of the group gross); fixed-amount
 * promos compute one discount and allocate it penny-exact across suites.
 * Group quote and group charge both call this so their math cannot drift.
 */
export function calculateGroupStayPricing(
  suites: GroupSuitePricingParams[]
): Array<ReturnType<typeof calculateDynamicStayPricing>> {
  const firstPass = suites.map((params) =>
    calculateDynamicStayPricing(params)
  );

  const promoRecord = suites[0]?.promoRecord ?? null;
  const promoApplied = firstPass.some((r) => r.dynamic.promoCode);
  if (
    !promoRecord ||
    promoRecord.discount_type === "percent" ||
    !promoApplied ||
    suites.length < 2
  ) {
    return firstPass;
  }

  const allocations = allocateFixedPromoDiscountCents({
    discountValueCents: promoRecord.discount_value,
    suiteAdjustedGrossCents: firstPass.map(
      (r) => r.dynamic.adjustedGrossCents
    ),
  });

  return suites.map((params, index) =>
    calculateDynamicStayPricing({
      ...params,
      promoDiscountOverrideCents: allocations[index],
    })
  );
}
