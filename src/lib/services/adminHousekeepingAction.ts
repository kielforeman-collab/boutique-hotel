"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  TriggerBookingEmailSchema,
  UpdateHousekeepingSchema,
} from "@/lib/types/operations";
import {
  sendBookingConfirmationEmail,
  sendPreArrivalEmail,
} from "@/lib/services/emailService";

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
  return { userId: user.id };
}

export async function updateRoomHousekeeping(input: unknown) {
  try {
    await requireAdmin();
    const parsed = UpdateHousekeepingSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error:
          parsed.error.issues[0]?.message || "Invalid housekeeping update.",
      };
    }

    const { roomId, status, assignedTo, notes } = parsed.data;
    const admin = createAdminClient();
    const now = new Date().toISOString();

    const { error } = await admin
      .from("rooms")
      .update({
        housekeeping_status: status,
        housekeeping_assigned_to: assignedTo,
        housekeeping_notes: notes,
        housekeeping_updated_at: now,
      })
      .eq("id", roomId);

    if (error) {
      return { success: false, error: error.message };
    }

    revalidatePath("/admin/housekeeping");
    revalidatePath("/admin/dashboard");
    return { success: true, updatedAt: now };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not update housekeeping status.",
    };
  }
}

export async function bulkMarkDeparturesDirty(roomIds: string[]) {
  try {
    await requireAdmin();
    if (!Array.isArray(roomIds) || roomIds.length === 0) {
      return { success: false, error: "No departing suites selected." };
    }

    const admin = createAdminClient();
    const now = new Date().toISOString();
    const { error } = await admin
      .from("rooms")
      .update({
        housekeeping_status: "dirty",
        housekeeping_updated_at: now,
      })
      .in("id", roomIds);

    if (error) return { success: false, error: error.message };

    revalidatePath("/admin/housekeeping");
    return { success: true, count: roomIds.length, updatedAt: now };
  } catch (err) {
    return {
      success: false,
      error:
        err instanceof Error
          ? err.message
          : "Could not update departing suites.",
    };
  }
}

export async function triggerBookingEmail(input: unknown) {
  try {
    await requireAdmin();
    const parsed = TriggerBookingEmailSchema.safeParse(input);
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid email request.",
      };
    }

    const { bookingId, template } = parsed.data;
    const result =
      template === "pre_arrival"
        ? await sendPreArrivalEmail(bookingId)
        : await sendBookingConfirmationEmail(bookingId, { ignoreToggle: true });

    revalidatePath("/admin/housekeeping");
    revalidatePath("/admin/bookings");

    if (!result.success) {
      return {
        success: false,
        error: result.error || "Email dispatch failed.",
      };
    }

    return {
      success: true,
      status: result.status,
      provider: result.provider,
    };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : "Failed to trigger email.",
    };
  }
}
