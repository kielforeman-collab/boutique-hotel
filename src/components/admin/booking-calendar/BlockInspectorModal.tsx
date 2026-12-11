"use client";

import { Loader2, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BLOCK_STYLES, type CalendarRoomItem } from "./calendarTypes";
import type { RoomBlocksState } from "./useRoomBlocks";

export default function BlockInspectorModal({
  initialRooms,
  blocks,
}: {
  initialRooms: CalendarRoomItem[];
  blocks: RoomBlocksState;
}) {
  const { selectedBlock, setSelectedBlock, deletingBlock, handleDeleteBlock } =
    blocks;

  if (!selectedBlock) return null;

  return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <span
                  className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border border-dashed ${
                    (
                      BLOCK_STYLES[selectedBlock.block_type] ??
                      BLOCK_STYLES.maintenance
                    ).badge
                  }`}
                >
                  {(
                    BLOCK_STYLES[selectedBlock.block_type] ??
                    BLOCK_STYLES.maintenance
                  ).label}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-2">
                  {initialRooms.find((r) => r.id === selectedBlock.room_id)
                    ?.name ?? "Suite Block"}
                </h3>
                <p className="text-xs font-bold text-slate-500 mt-0.5">
                  {selectedBlock.start_date} → {selectedBlock.end_date}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBlock(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {selectedBlock.reason && (
              <p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100">
                {selectedBlock.reason}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSelectedBlock(null)}
                className="rounded-xl"
              >
                Close
              </Button>
              <Button
                type="button"
                disabled={deletingBlock}
                onClick={() => handleDeleteBlock(selectedBlock)}
                className="rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
              >
                {deletingBlock ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <Trash2 className="h-4 w-4 mr-1.5" />
                )}
                Remove Block
              </Button>
            </div>
          </div>
        </div>
  );
}
