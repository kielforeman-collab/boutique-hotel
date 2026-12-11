import "server-only";

import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/utils/supabase/admin";
import type {
  AddonPricingMode,
  PromoCodeRecord,
  PromoDiscountType,
  RateAdjustmentType,
  RateRuleRecord,
  RateRuleType,
  StayAddonRecord,
} from "@/lib/types/revenue";
import { isLocalDevMode } from "@/lib/localDevMode";
import { resolvePromoClaimOutcome } from "./paymentUtils.ts";
import { logger } from "@/lib/logger";

export const REVENUE_CONFIG_CACHE_TAG = "revenue-config";

function normalizeRateRule(raw: Record<string, unknown>): RateRuleRecord {
  return {
    id: String(raw.id),
    name: String(raw.name ?? "Rate Rule"),
    room_id: raw.room_id ? String(raw.room_id) : null,
    rule_type: String(raw.rule_type ?? "seasonal") as RateRuleType,
    adjustment_type: String(raw.adjustment_type ?? "percent") as RateAdjustmentType,
    adjustment_value: Number(raw.adjustment_value ?? 0),
    start_date: raw.start_date ? String(raw.start_date).slice(0, 10) : null,
    end_date: raw.end_date ? String(raw.end_date).slice(0, 10) : null,
    days_of_week: Array.isArray(raw.days_of_week)
      ? raw.days_of_week.map((n) => Number(n)).filter((n) => Number.isInteger(n))
      : [],
    min_nights: Math.max(1, Number(raw.min_nights ?? 1) || 1),
    priority: Number(raw.priority ?? 10) || 10,
    is_active: Boolean(raw.is_active ?? true),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
  };
}

function normalizePromoCode(raw: Record<string, unknown>): PromoCodeRecord {
  return {
    id: String(raw.id),
    code: String(raw.code ?? "").toUpperCase(),
    description: String(raw.description ?? ""),
    discount_type: String(raw.discount_type ?? "percent") as PromoDiscountType,
    discount_value: Number(raw.discount_value ?? 0),
    min_nights: Math.max(1, Number(raw.min_nights ?? 1) || 1),
    valid_from: raw.valid_from ? String(raw.valid_from).slice(0, 10) : null,
    valid_to: raw.valid_to ? String(raw.valid_to).slice(0, 10) : null,
    max_uses:
      raw.max_uses === null || raw.max_uses === undefined
        ? null
        : Number(raw.max_uses),
    times_used: Math.max(0, Number(raw.times_used ?? 0) || 0),
    is_active: Boolean(raw.is_active ?? true),
    created_at: raw.created_at ? String(raw.created_at) : undefined,
  };
}

function normalizeStayAddon(raw: Record<string, unknown>): StayAddonRecord {
  return {
    id: String(raw.id),
    name: String(raw.name ?? "Add-On"),
    description: String(raw.description ?? ""),
    price_cents: Math.max(0, Number(raw.price_cents ?? 0) || 0),
    pricing_mode: String(raw.pricing_mode ?? "per_stay") as AddonPricingMode,
    is_active: Boolean(raw.is_active ?? true),
    sort_order: Number(raw.sort_order ?? 0) || 0,
    created_at: raw.created_at ? String(raw.created_at) : undefined,
  };
}

async function fetchActiveRevenueConfigUncached(): Promise<{
  rateRules: RateRuleRecord[];
  stayAddons: StayAddonRecord[];
}> {
  try {
    const admin = createAdminClient();
    const [rulesRes, addonsRes] = await Promise.all([
      admin
        .from("rate_rules")
        .select("*")
        .eq("is_active", true)
        .order("priority", { ascending: false }),
      admin
        .from("stay_addons")
        .select("*")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
    ]);

    const rateRules = rulesRes.error
      ? []
      : ((rulesRes.data ?? []) as Array<Record<string, unknown>>).map(
          normalizeRateRule
        );

    const stayAddons = addonsRes.error
      ? []
      : ((addonsRes.data ?? []) as Array<Record<string, unknown>>).map(
          normalizeStayAddon
        );

    return { rateRules, stayAddons };
  } catch {
    return { rateRules: [], stayAddons: [] };
  }
}

/**
 * Loads active dynamic rate rules and checkout stay add-ons (cached 60s, invalidated on admin edits).
 * Gracefully degrades to empty arrays if pre-migration DB lacks the tables.
 */
export const loadActiveRevenueConfig = unstable_cache(
  fetchActiveRevenueConfigUncached,
  ["active-revenue-config"],
  {
    tags: [REVENUE_CONFIG_CACHE_TAG],
    revalidate: 60,
  }
);

/**
 * Server-side exact case-insensitive promo code lookup.
 */
export async function lookupPromoCode(
  rawCode?: string | null
): Promise<PromoCodeRecord | null> {
  const cleaned = (rawCode || "").trim().toUpperCase();
  if (!cleaned) return null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("promo_codes")
      .select("*")
      .eq("code", cleaned)
      .maybeSingle();
    if (error || !data) return null;
    return normalizePromoCode(data as Record<string, unknown>);
  } catch {
    return null;
  }
}

/**
 * Audit #2 B3: atomically claims one promo usage slot BEFORE Square
 * capture, gating on the RPC boolean so two concurrent bookings cannot
 * both take the last slot. Returns the promo id on a successful claim
 * (needed to release), "cap-reached" when max_uses is exhausted, or
 * throws on RPC error in production (fail closed — no discount given
 * away, no slot burned). Read-modify-write fallback is Local Dev only.
 */
export async function claimPromoCodeUsage(
  code?: string | null
): Promise<
  | { claimed: true; promoId: string }
  | { claimed: false; reason: "no-code" | "cap-reached" }
> {
  const cleaned = (code || "").trim().toUpperCase();
  if (!cleaned) return { claimed: false, reason: "no-code" };

  const promo = await lookupPromoCode(cleaned);
  if (!promo) return { claimed: false, reason: "cap-reached" };

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("increment_promo_code_usage", {
    p_code: cleaned,
  });
  const outcome = resolvePromoClaimOutcome({
    rpcData: data,
    rpcError: error,
    isLocalDevMode: isLocalDevMode(),
  });

  if (outcome.kind === "claimed") {
    return { claimed: true, promoId: promo.id };
  }
  if (outcome.kind === "cap-reached") {
    return { claimed: false, reason: "cap-reached" };
  }
  if (outcome.kind === "error") {
    logger.error("claimPromoCodeUsage RPC failed — failing closed", {
      code: cleaned,
      error,
    });
    throw new Error(
      "Promo code could not be verified. Please try again in a moment."
    );
  }

  // Local Dev Mode fallback: read-modify-write against the adapter.
  const fresh = await lookupPromoCode(cleaned);
  if (!fresh) return { claimed: false, reason: "cap-reached" };
  if (fresh.max_uses !== null && fresh.times_used >= fresh.max_uses) {
    return { claimed: false, reason: "cap-reached" };
  }
  const { error: updateErr } = await admin
    .from("promo_codes")
    .update({ times_used: fresh.times_used + 1 })
    .eq("id", fresh.id);
  if (updateErr) {
    throw new Error(
      "Promo code could not be verified. Please try again in a moment."
    );
  }
  return { claimed: true, promoId: fresh.id };
}

/**
 * Audit #2 B3: releases a previously claimed promo slot after a failed
 * capture/decline (or compensating refund). Never throws — it runs in
 * compensation paths; a failed release is logged for manual correction.
 */
export async function releasePromoCodeUsage(
  promoId?: string | null
): Promise<void> {
  if (!promoId) return;
  try {
    const admin = createAdminClient();
    const { error } = await admin.rpc("decrement_promo_code_usage", {
      p_promo_id: promoId,
    });
    if (!error) return;
    if (!isLocalDevMode()) {
      logger.error("releasePromoCodeUsage RPC failed — slot not released", {
        promoId,
        error,
      });
      return;
    }
    // Local Dev Mode fallback: read-modify-write, floored at 0.
    const { data } = await admin
      .from("promo_codes")
      .select("*")
      .eq("id", promoId)
      .maybeSingle();
    if (!data) return;
    const timesUsed = Math.max(0, Number(data.times_used ?? 0) || 0);
    await admin
      .from("promo_codes")
      .update({ times_used: Math.max(0, timesUsed - 1) })
      .eq("id", promoId);
  } catch (err) {
    logger.error("releasePromoCodeUsage failed — slot not released", {
      promoId,
      error: err,
    });
  }
}
