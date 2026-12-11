import { useState, type TransitionStartFunction } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createRateRule,
  toggleRateRuleActive,
  deleteRateRule,
} from "@/lib/services/adminPricingAction";
import { formatCurrency } from "@/lib/utils";
import type {
  RateAdjustmentType,
  RateRuleRecord,
  RateRuleType,
} from "@/lib/types/revenue";

export function useRateRules(
  initialRateRules: RateRuleRecord[],
  currency: string,
  startTransition: TransitionStartFunction
) {
  const router = useRouter();
  const [rateRules, setRateRules] = useState<RateRuleRecord[]>(initialRateRules);

  // --- Rate Rule Form State ---
  const [ruleName, setRuleName] = useState("");
  const [ruleRoomId, setRuleRoomId] = useState("");
  const [ruleType, setRuleType] = useState<RateRuleType>("seasonal");
  const [adjType, setAdjType] = useState<RateAdjustmentType>("percent");
  const [adjInput, setAdjInput] = useState("15");
  const [ruleStartDate, setRuleStartDate] = useState("");
  const [ruleEndDate, setRuleEndDate] = useState("");
  const [ruleDays, setRuleDays] = useState<number[]>([5, 6]);
  const [ruleMinNights, setRuleMinNights] = useState("1");
  const [rulePriority, setRulePriority] = useState("20");

  const toggleRuleDay = (day: number) => {
    setRuleDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  // --- Rate Rule Handlers ---
  const handleCreateRule = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(adjInput);
    if (!Number.isFinite(numericVal)) {
      toast.error("Please enter a valid adjustment number.");
      return;
    }

    const adjustment_value =
      adjType === "percent"
        ? Math.round(numericVal)
        : Math.round(numericVal * 100);

    startTransition(async () => {
      const res = await createRateRule({
        name: ruleName.trim(),
        room_id: ruleRoomId || null,
        rule_type: ruleType,
        adjustment_type: adjType,
        adjustment_value,
        start_date: ruleType === "seasonal" && ruleStartDate ? ruleStartDate : null,
        end_date: ruleType === "seasonal" && ruleEndDate ? ruleEndDate : null,
        days_of_week: ruleType === "weekend" ? ruleDays : [],
        min_nights:
          ruleType === "los_discount"
            ? Math.max(2, Number(ruleMinNights) || 2)
            : Math.max(1, Number(ruleMinNights) || 1),
        priority: Number(rulePriority) || 10,
        is_active: true,
      });

      if (!res.success || !res.rule) {
        toast.error(res.error || "Could not create rate rule.");
        return;
      }

      setRateRules((prev) =>
        [res.rule as RateRuleRecord, ...prev].sort(
          (a, b) => b.priority - a.priority
        )
      );
      setRuleName("");
      toast.success("Dynamic rate rule created.");
      router.refresh();
    });
  };

  const handleToggleRule = (rule: RateRuleRecord) => {
    startTransition(async () => {
      const next = !rule.is_active;
      const res = await toggleRateRuleActive(rule.id, next);
      if (!res.success) {
        toast.error(res.error || "Failed to update rate rule.");
        return;
      }
      setRateRules((prev) =>
        prev.map((r) => (r.id === rule.id ? { ...r, is_active: next } : r))
      );
      toast.success(next ? "Rate rule activated." : "Rate rule paused.");
      router.refresh();
    });
  };

  const handleDeleteRule = (id: string) => {
    startTransition(async () => {
      const res = await deleteRateRule(id);
      if (!res.success) {
        toast.error(res.error || "Failed to delete rate rule.");
        return;
      }
      setRateRules((prev) => prev.filter((r) => r.id !== id));
      toast.success("Rate rule deleted.");
      router.refresh();
    });
  };

  function formatRuleAdjustment(rule: RateRuleRecord): string {
    if (rule.adjustment_type === "percent") {
      return `${rule.adjustment_value >= 0 ? "+" : ""}${rule.adjustment_value}%`;
    }
    if (rule.adjustment_type === "override_cents") {
      return `${formatCurrency(rule.adjustment_value, currency)} / night`;
    }
    const sign = rule.adjustment_value >= 0 ? "+" : "-";
    return `${sign}${formatCurrency(Math.abs(rule.adjustment_value), currency)} / night`;
  }

  return {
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
  };
}
