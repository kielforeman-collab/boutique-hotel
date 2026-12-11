"use client";

import { CalendarRange, Loader2, Plus, Power, Trash2 } from "lucide-react";
import type {
  RateAdjustmentType,
  RateRuleType,
} from "@/lib/types/revenue";
import type { RoomOption } from "./pricingTypes";
import type { useRateRules } from "./useRateRules";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function RatesTab({
  rates,
  rooms,
  currency,
  isPending,
}: {
  rates: ReturnType<typeof useRateRules>;
  rooms: RoomOption[];
  currency: string;
  isPending: boolean;
}) {
  const {
    rateRules,
    ruleName,
    setRuleName,
    ruleRoomId,
    setRuleRoomId,
    ruleType,
    setRuleType,
    adjType,
    setAdjType,
    adjInput,
    setAdjInput,
    ruleStartDate,
    setRuleStartDate,
    ruleEndDate,
    setRuleEndDate,
    ruleDays,
    ruleMinNights,
    setRuleMinNights,
    rulePriority,
    setRulePriority,
    toggleRuleDay,
    handleCreateRule,
    handleToggleRule,
    handleDeleteRule,
    formatRuleAdjustment,
  } = rates;

  const roomNameById = new Map(rooms.map((r) => [r.id, r.name]));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <form
        onSubmit={handleCreateRule}
        className="lg:col-span-5 bg-surface-container-lowest rounded-md border border-outline-variant p-6 space-y-4"
      >
        <h2 className="font-headline text-headline-md text-on-surface">
          Add Dynamic Rate Rule
        </h2>

        <div className="space-y-1.5">
          <label className="font-label text-[10px] uppercase text-on-surface-variant block">
            Rule Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Summer Peak (+20%) or Weekend Fri–Sat"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Rule Type
            </label>
            <select
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as RateRuleType)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="seasonal">Seasonal Dates</option>
              <option value="weekend">Days of Week</option>
              <option value="los_discount">Length of Stay</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Applies To Suite
            </label>
            <select
              value={ruleRoomId}
              onChange={(e) => setRuleRoomId(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="">All Suites</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Adjustment Mode
            </label>
            <select
              value={adjType}
              onChange={(e) =>
                setAdjType(e.target.value as RateAdjustmentType)
              }
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            >
              <option value="percent">Percent (+/- %)</option>
              <option value="fixed_cents">Fixed (+/- {currency})</option>
              <option value="override_cents">
                Nightly Override ({currency})
              </option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              {adjType === "percent"
                ? "Percent (e.g. 15 or -10)"
                : adjType === "override_cents"
                  ? `Nightly Rate (${currency})`
                  : `Delta (${currency}, e.g. 40 or -25)`}
            </label>
            <input
              type="number"
              step={adjType === "percent" ? "1" : "0.01"}
              required
              value={adjInput}
              onChange={(e) => setAdjInput(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        {ruleType === "seasonal" && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="font-label text-[10px] uppercase text-on-surface-variant block">
                Start Date
              </label>
              <input
                type="date"
                value={ruleStartDate}
                onChange={(e) => setRuleStartDate(e.target.value)}
                className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="font-label text-[10px] uppercase text-on-surface-variant block">
                End Date
              </label>
              <input
                type="date"
                value={ruleEndDate}
                onChange={(e) => setRuleEndDate(e.target.value)}
                className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-sm text-on-surface focus:outline-none focus:border-primary"
              />
            </div>
          </div>
        )}

        {ruleType === "weekend" && (
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Nights of Week
            </label>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_LABELS.map((label, idx) => {
                const active = ruleDays.includes(idx);
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleRuleDay(idx)}
                    className={`px-2.5 py-1 rounded-sm font-label text-[11px] uppercase border transition-colors ${
                      active
                        ? "bg-primary text-on-primary border-primary"
                        : "bg-surface-bright text-on-surface-variant border-outline-variant hover:border-primary"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Min Nights
            </label>
            <input
              type="number"
              min={1}
              max={60}
              value={ruleMinNights}
              onChange={(e) => setRuleMinNights(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="font-label text-[10px] uppercase text-on-surface-variant block">
              Priority (0–100)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              value={rulePriority}
              onChange={(e) => setRulePriority(e.target.value)}
              className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3 py-2 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-primary hover:bg-primary-container text-on-primary px-5 py-2.5 font-body text-label-lg transition-colors disabled:opacity-50"
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Plus className="h-4 w-4" />
          )}
          Save Rate Rule
        </button>
      </form>

      <div className="lg:col-span-7 space-y-3">
        {rateRules.length === 0 ? (
          <div className="rounded-md bg-surface-container-lowest border border-outline-variant p-8 text-center font-body text-body-md text-on-surface-variant">
            No dynamic rate rules configured yet. Base suite nightly rates
            apply to all dates.
          </div>
        ) : (
          rateRules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-md bg-surface-container-lowest border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                rule.is_active
                  ? "border-outline-variant"
                  : "border-outline-variant/50 opacity-65"
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-body text-title-md text-on-surface">
                    {rule.name}
                  </span>
                  <span
                    className={`font-label text-[10px] uppercase px-2 py-0.5 rounded-full ${
                      rule.adjustment_value < 0
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : "bg-secondary-container text-on-secondary-container"
                    }`}
                  >
                    {formatRuleAdjustment(rule)}
                  </span>
                  <span className="font-label text-[10px] uppercase px-2 py-0.5 rounded-sm bg-surface-container-low text-on-surface-variant border border-outline-variant">
                    {rule.rule_type.replace("_", " ")}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 font-label text-[11px] text-on-surface-variant">
                  <span>
                    Scope:{" "}
                    {rule.room_id
                      ? roomNameById.get(rule.room_id) || "Specific Suite"
                      : "All Suites"}
                  </span>
                  {rule.start_date && rule.end_date && (
                    <span className="inline-flex items-center gap-1">
                      <CalendarRange className="h-3 w-3" />
                      {rule.start_date} → {rule.end_date}
                    </span>
                  )}
                  {rule.days_of_week.length > 0 && (
                    <span>
                      Nights:{" "}
                      {rule.days_of_week
                        .map((d) => WEEKDAY_LABELS[d] ?? d)
                        .join(", ")}
                    </span>
                  )}
                  {rule.min_nights > 1 && (
                    <span>Min {rule.min_nights} nights</span>
                  )}
                  <span>Priority {rule.priority}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleToggleRule(rule)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm font-label text-[10px] uppercase border transition-colors ${
                    rule.is_active
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                      : "border-outline-variant bg-surface-container-low text-on-surface-variant hover:text-primary"
                  }`}
                >
                  <Power className="h-3 w-3" />
                  {rule.is_active ? "Active" : "Paused"}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDeleteRule(rule.id)}
                  aria-label={`Delete ${rule.name}`}
                  className="p-2 rounded-sm border border-outline-variant text-on-surface-variant hover:text-error hover:border-error transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
