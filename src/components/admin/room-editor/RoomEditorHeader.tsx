"use client";

import Link from "next/link";
import { ArrowLeft, ExternalLink, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatBedSummary, sqftToSqm } from "@/lib/services/roomUtils";
import { ROOM_STATUS_LABELS, type SuiteRecord } from "@/lib/types/rooms";
import type { useRoomGallery } from "./useRoomGallery";
import type { useSuiteDetails } from "./useSuiteDetails";

export default function RoomEditorHeader({
  details,
  gallery,
  initialSuite,
}: {
  details: ReturnType<typeof useSuiteDetails>;
  gallery: ReturnType<typeof useRoomGallery>;
  initialSuite: SuiteRecord;
}) {
  const {
    name,
    status,
    bedConfig,
    sizeSqft,
    slug,
    savingDetails,
    handleSaveAllDetails,
  } = details;
  const { images } = gallery;
  return (
    <>
    {/* Header Bar */}
    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="space-y-1">
        <Link
          href="/admin/rooms"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Inventory
        </Link>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            {name || "Edit Suite"}
          </h1>
          <span
            className={`text-[10px] font-black uppercase px-2.5 py-1 rounded-full border ${
              status === "active"
                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                : status === "draft"
                  ? "bg-amber-50 text-amber-800 border-amber-200"
                  : "bg-red-50 text-red-700 border-red-200"
            }`}
          >
            {ROOM_STATUS_LABELS[status]}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          {formatBedSummary(bedConfig)} · {sizeSqft} sq ft ({sqftToSqm(sizeSqft)} m²) ·{" "}
          {images.length} gallery photo{images.length === 1 ? "" : "s"}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Link
          href={`/rooms/${slug || initialSuite.id}`}
          target="_blank"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-2xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Preview Guest Page
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <Button
          type="button"
          disabled={savingDetails}
          onClick={handleSaveAllDetails}
          className="rounded-2xl bg-slate-900 hover:bg-amber-600 text-white font-bold px-6 py-5 shadow-md"
        >
          {savingDetails ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Save Suite Details
        </Button>
      </div>
    </div>
    </>
  );
}
