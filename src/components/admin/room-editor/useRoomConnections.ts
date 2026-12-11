import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateRoomConnections } from "@/lib/services/adminRoomAction";
import type { SuiteRecord } from "@/lib/types/rooms";

export function useRoomConnections(initialSuite: SuiteRecord) {
  const router = useRouter();
  // Adjoining suites state
  const [connectedIds, setConnectedIds] = useState<string[]>(
    initialSuite.connected_rooms.map((c) => c.id)
  );
  const [connectionNote, setConnectionNote] = useState(
    initialSuite.connected_rooms[0]?.connection_note ||
      "Connecting interior door"
  );
  const [savingConnections, setSavingConnections] = useState(false);

  const handleSaveConnections = async () => {
    try {
      setSavingConnections(true);
      const res = await updateRoomConnections({
        roomId: initialSuite.id,
        connectedRoomIds: connectedIds,
        connectionNote,
      });
      if (!res.success) {
        toast.error(res.error || "Could not save adjoining suites.");
        return;
      }
      toast.success("Adjoining suites saved.");
      router.refresh();
    } finally {
      setSavingConnections(false);
    }
  };

  return {
    connectedIds,
    setConnectedIds,
    connectionNote,
    setConnectionNote,
    savingConnections,
    handleSaveConnections,
  };
}
