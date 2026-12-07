import { redirect } from "next/navigation";
import { createClient } from "@/utils/supabase/server";
import { createAdminClient } from "@/utils/supabase/admin";
import AdminBookingsClient, {
  type AdminBookingItem,
} from "@/components/admin/AdminBookingsClient";
import type {
  BookingPaymentRecord,
  BookingRefundRecord,
} from "@/lib/types/payments";

export const dynamic = "force-dynamic";

export default async function AdminBookingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?next=/admin/bookings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (profile?.role !== "admin") redirect("/");

  const admin = createAdminClient();
  const [{ data: bookings }, { data: usersList }] = await Promise.all([
    admin
      .from("bookings")
      .select(
        "*, rooms(name), booking_payments(*), booking_refunds(*)"
      )
      .order("created_at", { ascending: false }),
    admin.auth.admin.listUsers({ perPage: 500 }),
  ]);

  const emailMap = new Map<string, string>();
  for (const u of usersList?.users ?? []) {
    if (u.id && u.email) emailMap.set(u.id, u.email);
  }

  const items: AdminBookingItem[] = (bookings ?? []).map(
    (b: Record<string, unknown>) => {
      const totalCents =
        Number(b.amount_total_cents || 0) ||
        Math.round(Number(b.total_price || 0) * 100);
      const room = b.rooms as { name?: string } | null | undefined;
      return {
        id: String(b.id),
        user_id: String(b.user_id),
        guest_email: emailMap.get(String(b.user_id)) || String(b.user_id).slice(0, 8),
        room_name: room?.name || "Luxury Suite",
        check_in: String(b.check_in),
        check_out: String(b.check_out),
        nights: Number(b.nights || 1),
        status: String(b.status || "confirmed"),
        payment_status: String(b.payment_status || "pending"),
        currency: String(b.currency || "CAD"),
        amount_total_cents: totalCents,
        amount_paid_cents: Number(b.amount_paid_cents || 0),
        amount_refunded_cents: Number(b.amount_refunded_cents || 0),
        created_at: String(b.created_at || ""),
        payments: (b.booking_payments ?? []) as BookingPaymentRecord[],
        refunds: (b.booking_refunds ?? []) as BookingRefundRecord[],
      };
    }
  );

  return <AdminBookingsClient initialBookings={items} />;
}
