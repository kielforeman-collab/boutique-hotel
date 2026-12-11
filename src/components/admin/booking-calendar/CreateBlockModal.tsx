"use client";

import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RoomBlockType } from "@/lib/types/pms";
import type { CalendarRoomItem } from "./calendarTypes";
import type { RoomBlocksState } from "./useRoomBlocks";

export default function CreateBlockModal({
  initialRooms,
  blocks,
}: {
  initialRooms: CalendarRoomItem[];
  blocks: RoomBlocksState;
}) {
  const {
    showBlockModal,
    setShowBlockModal,
    blockRoomId,
    setBlockRoomId,
    blockStartDate,
    setBlockStartDate,
    blockEndDate,
    setBlockEndDate,
    blockType,
    setBlockType,
    blockReason,
    setBlockReason,
    savingBlock,
    handleCreateBlock,
  } = blocks;

  if (!showBlockModal) return null;

  return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <form
            onSubmit={handleCreateBlock}
            className="w-full max-w-md bg-white rounded-3xl p-6 md:p-7 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-black text-slate-900">
                Block Suite Dates
              </h2>
              <button
                type="button"
                onClick={() => setShowBlockModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              Temporarily disable online booking for specific dates without
              taking the entire suite offline.
            </p>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">Suite</label>
                <select
                  value={blockRoomId}
                  onChange={(e) => setBlockRoomId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  {initialRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={blockStartDate}
                    onChange={(e) => setBlockStartDate(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700">
                    End Date (Re-opens)
                  </label>
                  <input
                    type="date"
                    value={blockEndDate}
                    onChange={(e) => setBlockEndDate(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Block Type
                </label>
                <select
                  value={blockType}
                  onChange={(e) =>
                    setBlockType(e.target.value as RoomBlockType)
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  <option value="maintenance">Maintenance</option>
                  <option value="renovation">Renovation</option>
                  <option value="owner_hold">Owner Hold</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Reason / Notes
                </label>
                <input
                  type="text"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder="e.g., HVAC servicing or carpet deep clean"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowBlockModal(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={savingBlock}
                className="rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold"
              >
                {savingBlock && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                Save Blackout Block
              </Button>
            </div>
          </form>
        </div>
  );
}
