"use client";

import type { Dispatch, SetStateAction } from "react";
import { BedDouble, Images, ShieldCheck, Sparkles } from "lucide-react";
import type { EditorTab } from "./roomEditorTypes";
import type { useRoomGallery } from "./useRoomGallery";
import type { useSuiteDetails } from "./useSuiteDetails";

export default function RoomEditorTabs({
  activeTab,
  setActiveTab,
  details,
  gallery,
}: {
  activeTab: EditorTab;
  setActiveTab: Dispatch<SetStateAction<EditorTab>>;
  details: ReturnType<typeof useSuiteDetails>;
  gallery: ReturnType<typeof useRoomGallery>;
}) {
  const { amenities } = details;
  const { images } = gallery;
  return (
    <>
    {/* Tabs */}
    <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
      {(
        [
          { id: "details", label: "Details & Specs", icon: BedDouble },
          {
            id: "gallery",
            label: `Photo Gallery (${images.length})`,
            icon: Images,
          },
          {
            id: "amenities",
            label: `Amenities & Highlights (${amenities.length})`,
            icon: Sparkles,
          },
          {
            id: "policies",
            label: "Stay Rules & Adjoining",
            icon: ShieldCheck,
          },
        ] as const
      ).map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2.5 rounded-2xl text-xs font-bold flex items-center gap-2 transition-all ${
              isActive
                ? "bg-slate-900 text-white shadow-sm"
                : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50"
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
