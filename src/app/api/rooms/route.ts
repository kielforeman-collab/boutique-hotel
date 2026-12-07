import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const featured = searchParams.get("featured");

    const admin = createAdminClient();

    if (id) {
      const [{ data, error }, { data: connections }, { data: allRooms }] =
        await Promise.all([
          admin.from("rooms").select("*").eq("id", id).maybeSingle(),
          admin
            .from("room_connections")
            .select("room_id, connected_room_id, connection_note")
            .eq("room_id", id),
          admin.from("rooms").select("id, name, category, price_per_night"),
        ]);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      if (!data) {
        return NextResponse.json({ error: "Room not found" }, { status: 404 });
      }

      const roomMap = new Map<string, Record<string, unknown>>();
      for (const r of allRooms ?? []) {
        roomMap.set(String(r.id), r as Record<string, unknown>);
      }

      const connected_rooms = (connections ?? [])
        .map((c) => {
          const target = roomMap.get(String(c.connected_room_id));
          if (!target) return null;
          return {
            id: String(target.id),
            name: String(target.name),
            category: String(target.category ?? ""),
            price_per_night: Number(target.price_per_night ?? 0),
            connection_note: String(
              c.connection_note ?? "Connecting interior door"
            ),
          };
        })
        .filter(Boolean);

      return NextResponse.json({
        room: { ...data, connected_rooms },
      });
    }

    let query = admin.from("rooms").select("*");
    if (featured === "true") {
      query = query.eq("is_featured", true);
    }

    const [{ data, error }, { data: connections }] = await Promise.all([
      query.order("created_at", { ascending: false }),
      admin
        .from("room_connections")
        .select("room_id, connected_room_id, connection_note"),
    ]);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const roomsList = data ?? [];
    const roomMap = new Map<string, Record<string, unknown>>();
    for (const r of roomsList) {
      roomMap.set(String(r.id), r as Record<string, unknown>);
    }

    const byRoom = new Map<
      string,
      Array<{ id: string; name: string; connection_note: string }>
    >();
    for (const c of connections ?? []) {
      const fromId = String(c.room_id);
      const target = roomMap.get(String(c.connected_room_id));
      if (!target) continue;
      const arr = byRoom.get(fromId) ?? [];
      arr.push({
        id: String(target.id),
        name: String(target.name),
        connection_note: String(
          c.connection_note ?? "Connecting interior door"
        ),
      });
      byRoom.set(fromId, arr);
    }

    const hydratedRooms = roomsList.map((r) => ({
      ...r,
      connected_rooms: byRoom.get(String(r.id)) ?? [],
    }));

    return NextResponse.json({ rooms: hydratedRooms });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to load suites.",
      },
      { status: 500 }
    );
  }
}
