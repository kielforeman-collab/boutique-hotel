"use client";

import type { Dispatch, SetStateAction } from "react";
import {
  Building2,
  CreditCard,
  DollarSign,
  KeyRound,
  Mail,
  Sliders,
} from "lucide-react";
import type { TabKey } from "./settingsTypes";

export default function SettingsTabs({
  activeTab,
  setActiveTab,
}: {
  activeTab: TabKey;
  setActiveTab: Dispatch<SetStateAction<TabKey>>;
}) {
  const tabs: Array<{ key: TabKey; label: string; icon: typeof KeyRound }> = [
    { key: "square", label: "Square Credentials", icon: KeyRound },
    { key: "taxes", label: "Currency, Taxes & Fees", icon: DollarSign },
    { key: "policy", label: "Deposit & Cancellation", icon: Sliders },
    { key: "methods", label: "Payment Methods", icon: CreditCard },
    { key: "email", label: "Transactional Email", icon: Mail },
    { key: "branding", label: "Branding & Contact", icon: Building2 },
  ];

  return (
    <>
      {/* Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 bg-white border border-slate-200 rounded-2xl shadow-sm">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 min-w-[150px] flex items-center justify-center gap-2 py-3 px-4 rounded-xl text-xs font-bold transition-all ${
                isActive
                  ? "bg-slate-950 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-900 hover:bg-slate-50"
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>
    </>
  );
}
