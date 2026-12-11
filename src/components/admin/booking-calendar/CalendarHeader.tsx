"use client";

import type { Dispatch, SetStateAction } from "react";
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Plus,
  Wrench,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { addIsoDays } from "@/lib/services/calendarUtils";
import {
  BLOCK_STYLES,
  STATUS_STYLES,
  type CalendarRoomItem,
} from "./calendarTypes";
import type { RoomBlocksState } from "./useRoomBlocks";
import type { ManualBookingState } from "./useManualBooking";

export default function CalendarHeader({
  initialRooms,
  todayIso,
  dates,
  categories,
  windowDays,
  setWindowDays,
  setWindowStart,
  categoryFilter,
  setCategoryFilter,
  showInactive,
  setShowInactive,
  blocks,
  manual,
}: {
  initialRooms: CalendarRoomItem[];
  todayIso: string;
  dates: string[];
  categories: string[];
  windowDays: 14 | 30;
  setWindowDays: Dispatch<SetStateAction<14 | 30>>;
  setWindowStart: Dispatch<SetStateAction<string>>;
  categoryFilter: string;
  setCategoryFilter: Dispatch<SetStateAction<string>>;
  showInactive: boolean;
  setShowInactive: Dispatch<SetStateAction<boolean>>;
  blocks: RoomBlocksState;
  manual: ManualBookingState;
}) {
  const {
    setBlockRoomId,
    setBlockStartDate,
    setBlockEndDate,
    setShowBlockModal,
  } = blocks;
  const { setNewRoomId, setNewCheckIn, setNewCheckOut, setShowBookingModal } =
    manual;

  return (
    <>
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-amber-600 mb-1">
            <CalendarRange className="h-5 w-5" />
            <span className="text-[11px] font-black uppercase tracking-widest">
              Front-Desk Tape Chart
            </span>
          </div>
          <h1 className="text-3xl font-black tracking-tight text-slate-900">
            Visual Booking Calendar
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Manage suite occupancy, maintenance blackout dates, check-ins,
            no-shows, and walk-in reservations in one timeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setBlockRoomId(initialRooms[0]?.id ?? "");
              setBlockStartDate(todayIso);
              setBlockEndDate(addIsoDays(todayIso, 2));
              setShowBlockModal(true);
            }}
            className="rounded-xl border-orange-200 bg-orange-50/70 text-orange-800 hover:bg-orange-100 font-bold"
          >
            <Wrench className="h-4 w-4 mr-2" />
            Block Dates
          </Button>
          <Button
            type="button"
            onClick={() => {
              setNewRoomId(initialRooms[0]?.id ?? "");
              setNewCheckIn(todayIso);
              setNewCheckOut(addIsoDays(todayIso, 2));
              setShowBookingModal(true);
            }}
            className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold shadow-md"
          >
            <Plus className="h-4 w-4 mr-2" />
            New Reservation
          </Button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWindowStart((s) => addIsoDays(s, -7))}
            className="rounded-xl"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWindowStart(addIsoDays(todayIso, -2))}
            className="rounded-xl font-bold text-xs"
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setWindowStart((s) => addIsoDays(s, 7))}
            className="rounded-xl"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <span className="ml-2 text-xs font-bold text-slate-600">
            {dates[0]} → {dates[dates.length - 1]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            {([14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setWindowDays(days)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  windowDays === days
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {days} Days
              </button>
            ))}
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={showInactive}
              onChange={(e) => setShowInactive(e.target.checked)}
              className="accent-amber-600"
            />
            Show Cancelled / No-Show
          </label>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
        {["confirmed", "checked_in", "pending_payment", "checked_out"].map(
          (key) => (
            <span
              key={key}
              className={`px-2.5 py-1 rounded-full border ${STATUS_STYLES[key].badge}`}
            >
              {STATUS_STYLES[key].label}
            </span>
          )
        )}
        {(["maintenance", "owner_hold", "ota_sync"] as const).map((key) => (
          <span
            key={key}
            className={`px-2.5 py-1 rounded-full border border-dashed ${BLOCK_STYLES[key].badge}`}
          >
            {BLOCK_STYLES[key].label}
          </span>
        ))}
        <span className="text-slate-400 font-medium ml-auto hidden md:inline">
          Tip: Click any empty cell to reserve, or Alt+Click to block dates
        </span>
      </div>
    </>
  );
}
