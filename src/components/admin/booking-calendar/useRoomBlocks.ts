import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { addIsoDays } from "@/lib/services/calendarUtils";
import {
  createRoomBlock,
  deleteRoomBlock,
} from "@/lib/services/adminCalendarAction";
import type { RoomBlockRecord, RoomBlockType } from "@/lib/types/pms";
import type { CalendarRoomItem } from "./calendarTypes";

export function useRoomBlocks({
  initialBlocks,
  initialRooms,
  todayIso,
}: {
  initialBlocks: RoomBlockRecord[];
  initialRooms: CalendarRoomItem[];
  todayIso: string;
}) {
  const router = useRouter();
  const [blocks, setBlocks] = useState<RoomBlockRecord[]>(initialBlocks);

  // Selected block inspector state
  const [selectedBlock, setSelectedBlock] = useState<RoomBlockRecord | null>(
    null
  );
  const [deletingBlock, setDeletingBlock] = useState(false);

  // Create Block modal state
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [blockRoomId, setBlockRoomId] = useState(initialRooms[0]?.id ?? "");
  const [blockStartDate, setBlockStartDate] = useState(todayIso);
  const [blockEndDate, setBlockEndDate] = useState(addIsoDays(todayIso, 2));
  const [blockType, setBlockType] = useState<RoomBlockType>("maintenance");
  const [blockReason, setBlockReason] = useState("");
  const [savingBlock, setSavingBlock] = useState(false);

  const openQuickBlockForCell = (roomId: string, isoDate: string) => {
    setBlockRoomId(roomId);
    setBlockStartDate(isoDate);
    setBlockEndDate(addIsoDays(isoDate, 2));
    setBlockType("maintenance");
    setBlockReason("");
    setShowBlockModal(true);
  };

  const handleCreateBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingBlock(true);
      const res = await createRoomBlock({
        room_id: blockRoomId,
        start_date: blockStartDate,
        end_date: blockEndDate,
        block_type: blockType,
        reason: blockReason,
      });
      if (!res.success || !res.block) {
        toast.error(res.error || "Could not create blackout block.");
        return;
      }
      setBlocks((prev) => [...prev, res.block as RoomBlockRecord]);
      setShowBlockModal(false);
      setBlockReason("");
      toast.success("Blackout block added to calendar.");
      router.refresh();
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDeleteBlock = async (block: RoomBlockRecord) => {
    try {
      setDeletingBlock(true);
      const res = await deleteRoomBlock(block.id);
      if (!res.success) {
        toast.error(res.error || "Could not delete block.");
        return;
      }
      setBlocks((prev) => prev.filter((item) => item.id !== block.id));
      setSelectedBlock(null);
      toast.success("Blackout block removed.");
      router.refresh();
    } finally {
      setDeletingBlock(false);
    }
  };

  return {
    blocks,
    selectedBlock,
    setSelectedBlock,
    deletingBlock,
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
    openQuickBlockForCell,
    handleCreateBlock,
    handleDeleteBlock,
  };
}

export type RoomBlocksState = ReturnType<typeof useRoomBlocks>;
