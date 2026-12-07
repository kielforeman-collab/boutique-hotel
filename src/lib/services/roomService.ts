/**
 * Room mutations (create/delete) live in src/lib/services/adminRoomAction.ts (admin-verified Server Actions).
 * Read helpers call /api/rooms so they work identically in both Supabase and Local Dev Mode.
 */

export const getAllRooms = async (options?: { includeDrafts?: boolean }) => {
  const qs = options?.includeDrafts ? "?includeDrafts=true" : "";
  const res = await fetch(`/api/rooms${qs}`, { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch rooms");
  const json = await res.json();
  return json.rooms ?? [];
};

export const getRoomById = async (id: string) => {
  try {
    const res = await fetch(`/api/rooms?id=${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json.room ?? null;
  } catch (error) {
    console.error("Error fetching room details:", error);
    return null;
  }
};

export const getFeaturedRooms = async () => {
  const res = await fetch("/api/rooms?featured=true", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch featured rooms");
  const json = await res.json();
  return json.rooms ?? [];
};