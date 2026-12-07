"use server";

import crypto from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";

const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

const CreateRoomSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().min(5).max(2000),
  price_per_night: z.coerce.number().positive().max(100000),
  category: z.string().trim().min(2).max(60),
  capacity: z.coerce.number().int().min(1).max(20).default(2),
  is_featured: z.boolean().default(false),
});

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) throw new Error("Authentication required.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") {
    throw new Error("Administrator privileges required.");
  }

  return user;
}

export async function createAdminRoom(formData: FormData) {
  try {
    await requireAdmin();

    const parsed = CreateRoomSchema.safeParse({
      name: formData.get("name"),
      description: formData.get("description"),
      price_per_night: formData.get("price_per_night"),
      category: formData.get("category"),
      capacity: formData.get("capacity") ?? 2,
      is_featured: formData.get("is_featured") === "true",
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid suite details.",
      };
    }

    const imageEntry = formData.get("image");
    if (!(imageEntry instanceof File) || imageEntry.size === 0) {
      return { success: false, error: "Please upload a suite image." };
    }

    if (imageEntry.size > MAX_IMAGE_BYTES) {
      return {
        success: false,
        error: "Image exceeds maximum allowed size of 5 MB.",
      };
    }

    const safeExt = ALLOWED_IMAGE_TYPES[imageEntry.type];
    if (!safeExt) {
      return {
        success: false,
        error: "Unsupported image format. Please upload JPG, PNG, WebP, or AVIF.",
      };
    }

    const admin = createAdminClient();
    const filePath = `room-photos/${crypto.randomUUID()}.${safeExt}`;
    const arrayBuffer = await imageEntry.arrayBuffer();

    const { error: uploadError } = await admin.storage
      .from("room-images")
      .upload(filePath, arrayBuffer, {
        contentType: imageEntry.type,
        upsert: false,
      });

    if (uploadError) {
      return { success: false, error: uploadError.message };
    }

    const {
      data: { publicUrl },
    } = admin.storage.from("room-images").getPublicUrl(filePath);

    const { error: insertError } = await admin.from("rooms").insert([
      {
        ...parsed.data,
        image_url: publicUrl,
      },
    ]);

    if (insertError) {
      return { success: false, error: insertError.message };
    }

    revalidatePath("/");
    revalidatePath("/rooms");
    revalidatePath("/admin/rooms");
    revalidatePath("/admin/calendar");
    revalidatePath("/admin/reports");
    revalidatePath("/admin/channels");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to create suite.",
    };
  }
}

const UpdateRoomSchema = CreateRoomSchema.extend({
  id: z.string().uuid("Valid suite ID is required."),
});

export async function updateAdminRoom(formData: FormData) {
  try {
    await requireAdmin();

    const parsed = UpdateRoomSchema.safeParse({
      id: formData.get("id"),
      name: formData.get("name"),
      description: formData.get("description"),
      price_per_night: formData.get("price_per_night"),
      category: formData.get("category"),
      capacity: formData.get("capacity") ?? 2,
      is_featured: formData.get("is_featured") === "true",
    });

    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid suite details.",
      };
    }

    const { id, ...fields } = parsed.data;
    const admin = createAdminClient();
    const patch: Record<string, unknown> = { ...fields };

    const imageEntry = formData.get("image");
    if (imageEntry instanceof File && imageEntry.size > 0) {
      if (imageEntry.size > MAX_IMAGE_BYTES) {
        return {
          success: false,
          error: "Image exceeds maximum allowed size of 5 MB.",
        };
      }

      const safeExt = ALLOWED_IMAGE_TYPES[imageEntry.type];
      if (!safeExt) {
        return {
          success: false,
          error:
            "Unsupported image format. Please upload JPG, PNG, WebP, or AVIF.",
        };
      }

      const filePath = `room-photos/${crypto.randomUUID()}.${safeExt}`;
      const arrayBuffer = await imageEntry.arrayBuffer();

      const { error: uploadError } = await admin.storage
        .from("room-images")
        .upload(filePath, arrayBuffer, {
          contentType: imageEntry.type,
          upsert: false,
        });

      if (uploadError) {
        return { success: false, error: uploadError.message };
      }

      const {
        data: { publicUrl },
      } = admin.storage.from("room-images").getPublicUrl(filePath);
      patch.image_url = publicUrl;
    }

    const { data: updated, error: updateError } = await admin
      .from("rooms")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();

    if (updateError || !updated) {
      return {
        success: false,
        error: updateError?.message || "Failed to update suite.",
      };
    }

    revalidatePath("/");
    revalidatePath("/rooms");
    revalidatePath(`/rooms/${id}`);
    revalidatePath(`/checkout/${id}`);
    revalidatePath("/admin/rooms");
    revalidatePath("/admin/calendar");
    revalidatePath("/admin/reports");
    revalidatePath("/admin/channels");

    return { success: true, room: updated };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to update suite.",
    };
  }
}

export async function deleteAdminRoom(roomId: string) {
  try {
    await requireAdmin();

    if (!roomId || typeof roomId !== "string") {
      return { success: false, error: "Invalid suite ID." };
    }

    const admin = createAdminClient();
    const { error } = await admin.from("rooms").delete().eq("id", roomId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/");
    revalidatePath("/rooms");
    revalidatePath("/admin/rooms");
    revalidatePath("/admin/calendar");

    return { success: true };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to delete suite.",
    };
  }
}

const UpdateRoomConnectionsSchema = z.object({
  roomId: z.string().uuid("Valid suite ID is required."),
  connectedRoomIds: z.array(z.string().uuid()).max(20),
  connectionNote: z
    .string()
    .trim()
    .max(120)
    .default("Connecting interior door"),
});

/**
 * Updates bidirectional adjoining/connected room links for a suite.
 */
export async function updateRoomConnections(input: unknown) {
  try {
    await requireAdmin();
    const parsed = UpdateRoomConnectionsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message || "Invalid room connection payload.",
      };
    }

    const { roomId, connectionNote } = parsed.data;
    const uniqueTargets = Array.from(
      new Set(parsed.data.connectedRoomIds.filter((id) => id !== roomId))
    );

    const admin = createAdminClient();

    // Remove existing links touching roomId (both directions)
    await admin.from("room_connections").delete().eq("room_id", roomId);
    await admin
      .from("room_connections")
      .delete()
      .eq("connected_room_id", roomId);

    if (uniqueTargets.length > 0) {
      const pairs = uniqueTargets.flatMap((targetId) => [
        {
          room_id: roomId,
          connected_room_id: targetId,
          connection_note: connectionNote || "Connecting interior door",
        },
        {
          room_id: targetId,
          connected_room_id: roomId,
          connection_note: connectionNote || "Connecting interior door",
        },
      ]);

      const { error: insertErr } = await admin
        .from("room_connections")
        .upsert(pairs, { onConflict: "room_id,connected_room_id" });

      if (insertErr) {
        return { success: false, error: insertErr.message };
      }
    }

    revalidatePath("/admin/rooms");
    revalidatePath("/admin/calendar");
    revalidatePath("/rooms");
    revalidatePath(`/rooms/${roomId}`);
    for (const targetId of uniqueTargets) {
      revalidatePath(`/rooms/${targetId}`);
    }

    return { success: true, connectedRoomIds: uniqueTargets };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Failed to update adjoining suites.",
    };
  }
}
