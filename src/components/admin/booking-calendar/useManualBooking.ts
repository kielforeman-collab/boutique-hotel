import {
  useMemo,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { calculateInclusiveStayPricing } from "@/lib/services/pricing";
import { addIsoDays, diffIsoDays } from "@/lib/services/calendarUtils";
import { createManualBooking } from "@/lib/services/adminCalendarAction";
import type { PublicHotelSettings } from "@/lib/types/payments";
import type { BookingSourceRecord } from "@/lib/types/pms";
import type { CalendarBookingItem, CalendarRoomItem } from "./calendarTypes";

export function useManualBooking({
  initialRooms,
  sources,
  settings,
  todayIso,
  setBookings,
}: {
  initialRooms: CalendarRoomItem[];
  sources: BookingSourceRecord[];
  settings: PublicHotelSettings;
  todayIso: string;
  setBookings: Dispatch<SetStateAction<CalendarBookingItem[]>>;
}) {
  const router = useRouter();
  // Create Manual Booking modal state
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [newRoomId, setNewRoomId] = useState(initialRooms[0]?.id ?? "");
  const [newCheckIn, setNewCheckIn] = useState(todayIso);
  const [newCheckOut, setNewCheckOut] = useState(addIsoDays(todayIso, 2));
  const [newGuestName, setNewGuestName] = useState("");
  const [newGuestEmail, setNewGuestEmail] = useState("");
  const [newGuestPhone, setNewGuestPhone] = useState("");
  const [newSourceId, setNewSourceId] = useState(
    sources.find((s) => s.code === "walk_in")?.id ?? sources[0]?.id ?? ""
  );
  const [newSourceNote, setNewSourceNote] = useState("");
  const [newInternalNotes, setNewInternalNotes] = useState("");
  const [newPaymentMode, setNewPaymentMode] = useState<
    "unpaid" | "deposit_collected" | "paid_in_full"
  >("deposit_collected");
  const [creatingBooking, setCreatingBooking] = useState(false);

  const manualBookingPricing = useMemo(() => {
    const room = initialRooms.find((r) => r.id === newRoomId);
    if (!room || !newCheckIn || !newCheckOut || newCheckOut <= newCheckIn) {
      return null;
    }
    const nights = diffIsoDays(newCheckIn, newCheckOut);
    if (nights <= 0 || nights > 60) return null;
    return calculateInclusiveStayPricing({
      nightlyRateDollars: room.price_per_night,
      nights,
      paymentPlan: newPaymentMode === "paid_in_full" ? "full" : "deposit",
      settings,
    });
  }, [initialRooms, newRoomId, newCheckIn, newCheckOut, newPaymentMode, settings]);

  const openQuickBookingForCell = (roomId: string, isoDate: string) => {
    setNewRoomId(roomId);
    setNewCheckIn(isoDate);
    setNewCheckOut(addIsoDays(isoDate, 2));
    setShowBookingModal(true);
  };

  const handleCreateManualBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreatingBooking(true);
      const res = await createManualBooking({
        room_id: newRoomId,
        check_in: newCheckIn,
        check_out: newCheckOut,
        guest_name: newGuestName,
        guest_email: newGuestEmail,
        guest_phone: newGuestPhone,
        booking_source_id: newSourceId || undefined,
        business_source_note: newSourceNote,
        internal_notes: newInternalNotes,
        desk_payment_mode: newPaymentMode,
      });

      if (!res.success || !res.booking) {
        toast.error(res.error || "Could not create reservation.");
        return;
      }

      const b = res.booking as Record<string, unknown>;
      const room = initialRooms.find((r) => r.id === newRoomId);
      const source =
        sources.find((s) => s.id === newSourceId) ?? sources[0];

      const newItem: CalendarBookingItem = {
        id: String(b.id),
        room_id: String(b.room_id),
        room_name: room?.name ?? "Suite",
        check_in: String(b.check_in).slice(0, 10),
        check_out: String(b.check_out).slice(0, 10),
        nights: Number(b.nights || 1),
        status: String(b.status || "confirmed"),
        payment_status: String(b.payment_status || "pending"),
        currency: String(b.currency || settings.currency),
        amount_total_cents: Number(b.amount_total_cents || 0),
        amount_paid_cents: Number(b.amount_paid_cents || 0),
        amount_refunded_cents: 0,
        deposit_required_cents: Number(b.deposit_required_cents || 0),
        guest_name: newGuestName,
        guest_email: newGuestEmail,
        guest_phone: newGuestPhone,
        internal_notes: newInternalNotes,
        business_source_note: newSourceNote,
        source_name: source?.name ?? "Direct Website",
        source_color: source?.color_hex ?? "#059669",
        checked_in_at: null,
        checked_out_at: null,
        no_show_at: null,
      };

      setBookings((prev) => [...prev, newItem]);
      setShowBookingModal(false);
      setNewGuestName("");
      setNewGuestEmail("");
      setNewGuestPhone("");
      setNewSourceNote("");
      setNewInternalNotes("");
      toast.success(`Reservation created for ${newItem.guest_name}.`);
      router.refresh();
    } finally {
      setCreatingBooking(false);
    }
  };

  return {
    showBookingModal,
    setShowBookingModal,
    newRoomId,
    setNewRoomId,
    newCheckIn,
    setNewCheckIn,
    newCheckOut,
    setNewCheckOut,
    newGuestName,
    setNewGuestName,
    newGuestEmail,
    setNewGuestEmail,
    newGuestPhone,
    setNewGuestPhone,
    newSourceId,
    setNewSourceId,
    newSourceNote,
    setNewSourceNote,
    newInternalNotes,
    setNewInternalNotes,
    newPaymentMode,
    setNewPaymentMode,
    creatingBooking,
    manualBookingPricing,
    openQuickBookingForCell,
    handleCreateManualBooking,
  };
}

export type ManualBookingState = ReturnType<typeof useManualBooking>;
