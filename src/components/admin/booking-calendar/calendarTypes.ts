import type { RoomBlockType } from "@/lib/types/pms";

export interface CalendarRoomItem {
  id: string;
  name: string;
  category: string;
  price_per_night: number;
  connected_room_names: string[];
}

export interface CalendarBookingItem {
  id: string;
  room_id: string;
  room_name: string;
  check_in: string;
  check_out: string;
  nights: number;
  status: string;
  payment_status: string;
  currency: string;
  amount_total_cents: number;
  amount_paid_cents: number;
  amount_refunded_cents: number;
  deposit_required_cents: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  internal_notes: string;
  business_source_note: string;
  source_name: string;
  source_color: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  no_show_at: string | null;
}

export const STATUS_STYLES: Record<
  string,
  { bar: string; badge: string; label: string }
> = {
  confirmed: {
    bar: "bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
    label: "Confirmed",
  },
  checked_in: {
    bar: "bg-blue-600 hover:bg-blue-700 text-white border-blue-700",
    badge: "bg-blue-50 text-blue-700 border-blue-200",
    label: "Checked In",
  },
  checked_out: {
    bar: "bg-slate-500 hover:bg-slate-600 text-white border-slate-600",
    badge: "bg-slate-100 text-slate-700 border-slate-200",
    label: "Checked Out",
  },
  pending_payment: {
    bar: "bg-amber-500 hover:bg-amber-600 text-slate-950 border-amber-600",
    badge: "bg-amber-50 text-amber-800 border-amber-200",
    label: "Hold / Pending",
  },
  no_show: {
    bar: "bg-rose-600 hover:bg-rose-700 text-white border-rose-700 opacity-75",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
    label: "No-Show",
  },
  cancelled: {
    bar: "bg-zinc-300 hover:bg-zinc-400 text-zinc-700 border-zinc-400 line-through opacity-70",
    badge: "bg-zinc-100 text-zinc-600 border-zinc-200",
    label: "Cancelled",
  },
};

export const BLOCK_STYLES: Record<
  RoomBlockType,
  { bar: string; label: string; badge: string }
> = {
  maintenance: {
    bar: "bg-orange-100 hover:bg-orange-200 text-orange-900 border-orange-400 border-dashed",
    badge: "bg-orange-50 text-orange-800 border-orange-200",
    label: "Maintenance",
  },
  renovation: {
    bar: "bg-red-100 hover:bg-red-200 text-red-900 border-red-400 border-dashed",
    badge: "bg-red-50 text-red-800 border-red-200",
    label: "Renovation",
  },
  owner_hold: {
    bar: "bg-purple-100 hover:bg-purple-200 text-purple-900 border-purple-400 border-dashed",
    badge: "bg-purple-50 text-purple-800 border-purple-200",
    label: "Owner Hold",
  },
  ota_sync: {
    bar: "bg-cyan-100 hover:bg-cyan-200 text-cyan-900 border-cyan-400 border-dashed",
    badge: "bg-cyan-50 text-cyan-800 border-cyan-200",
    label: "OTA Sync Block",
  },
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatDayHeader(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  return {
    weekday: DAY_NAMES[dow],
    day: d,
    month: MONTH_NAMES[m - 1],
    isWeekend: dow === 5 || dow === 6,
  };
}
