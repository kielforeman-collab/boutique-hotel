import { useState, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { formatCurrency } from "@/lib/utils";
import {
  recordManualDeskPayment,
  transitionBookingStatus,
  updateBookingInternalNotes,
} from "@/lib/services/adminCalendarAction";
import type { BookingLifecycleStatus } from "@/lib/types/pms";
import { STATUS_STYLES, type CalendarBookingItem } from "./calendarTypes";

export function useBookingDrawer({
  setBookings,
}: {
  setBookings: Dispatch<SetStateAction<CalendarBookingItem[]>>;
}) {
  const router = useRouter();
  // Selected booking drawer state
  const [selectedBooking, setSelectedBooking] =
    useState<CalendarBookingItem | null>(null);
  const [drawerNotes, setDrawerNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [deskPayDollars, setDeskPayDollars] = useState("");
  const [recordingPay, setRecordingPay] = useState(false);
  const [linkLoading, setLinkLoading] = useState(false);

  const openBookingDrawer = (b: CalendarBookingItem) => {
    setSelectedBooking(b);
    setDrawerNotes(b.internal_notes);
    const bal = Math.max(0, b.amount_total_cents - b.amount_paid_cents);
    setDeskPayDollars((bal / 100).toFixed(2));
  };

  const handleTransitionStatus = async (
    booking: CalendarBookingItem,
    nextStatus: BookingLifecycleStatus
  ) => {
    if (
      nextStatus === "no_show" &&
      !confirm(
        `Mark ${booking.guest_name}'s stay as No-Show? This retains the 1-night deposit per hotel policy and releases remaining nights back to inventory.`
      )
    ) {
      return;
    }
    if (
      nextStatus === "checked_out" &&
      booking.amount_total_cents > booking.amount_paid_cents
    ) {
      const due = formatCurrency(
        booking.amount_total_cents - booking.amount_paid_cents,
        booking.currency
      );
      if (
        !confirm(
          `This reservation still has an unpaid balance of ${due}. Proceed with Check-Out anyway?`
        )
      ) {
        return;
      }
    }

    try {
      setTransitioning(true);
      const res = await transitionBookingStatus({
        bookingId: booking.id,
        nextStatus,
        internalNotes: drawerNotes,
      });

      if (!res.success) {
        toast.error(res.error || "Status transition failed.");
        return;
      }

      const nowIso = new Date().toISOString();
      const patch: Partial<CalendarBookingItem> = {
        status: nextStatus,
        internal_notes: drawerNotes,
        checked_in_at:
          nextStatus === "checked_in" ? nowIso : booking.checked_in_at,
        checked_out_at:
          nextStatus === "checked_out" ? nowIso : booking.checked_out_at,
        no_show_at: nextStatus === "no_show" ? nowIso : booking.no_show_at,
      };

      setBookings((prev) =>
        prev.map((item) =>
          item.id === booking.id ? { ...item, ...patch } : item
        )
      );
      setSelectedBooking((prev) =>
        prev && prev.id === booking.id ? { ...prev, ...patch } : prev
      );
      toast.success(
        `Reservation marked ${STATUS_STYLES[nextStatus]?.label ?? nextStatus}.`
      );
      router.refresh();
    } finally {
      setTransitioning(false);
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedBooking) return;
    try {
      setSavingNotes(true);
      const res = await updateBookingInternalNotes({
        bookingId: selectedBooking.id,
        internalNotes: drawerNotes,
      });
      if (!res.success) {
        toast.error(res.error || "Could not save notes.");
        return;
      }
      setBookings((prev) =>
        prev.map((b) =>
          b.id === selectedBooking.id
            ? { ...b, internal_notes: drawerNotes }
            : b
        )
      );
      setSelectedBooking((prev) =>
        prev ? { ...prev, internal_notes: drawerNotes } : null
      );
      toast.success("Front-desk notes saved.");
    } finally {
      setSavingNotes(false);
    }
  };

  const handleRecordDeskPayment = async () => {
    if (!selectedBooking) return;
    const cents = Math.round(Number(deskPayDollars) * 100);
    if (!Number.isFinite(cents) || cents <= 0) {
      toast.warning("Enter a valid positive payment amount.");
      return;
    }
    try {
      setRecordingPay(true);
      const res = await recordManualDeskPayment({
        bookingId: selectedBooking.id,
        amountCents: cents,
      });
      if (!res.success) {
        toast.error(res.error || "Could not record payment.");
        return;
      }
      const applied = Number(res.appliedCents || 0);
      const nextPaid = selectedBooking.amount_paid_cents + applied;
      const nextPayStatus =
        nextPaid >= selectedBooking.amount_total_cents
          ? "paid"
          : "deposit_paid";

      setBookings((prev) =>
        prev.map((b) =>
          b.id === selectedBooking.id
            ? {
                ...b,
                amount_paid_cents: nextPaid,
                payment_status: nextPayStatus,
              }
            : b
        )
      );
      setSelectedBooking((prev) =>
        prev
          ? {
              ...prev,
              amount_paid_cents: nextPaid,
              payment_status: nextPayStatus,
            }
          : null
      );
      const newBal = Math.max(
        0,
        selectedBooking.amount_total_cents - nextPaid
      );
      setDeskPayDollars((newBal / 100).toFixed(2));
      toast.success(
        `Recorded ${formatCurrency(applied, selectedBooking.currency)} desk payment.`
      );
      router.refresh();
    } finally {
      setRecordingPay(false);
    }
  };

  const handleCopyBalanceLink = async (booking: CalendarBookingItem) => {
    try {
      setLinkLoading(true);
      const res = await fetch("/api/payments/square/balance-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: booking.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) {
        throw new Error(data.error || "Could not create Square balance link.");
      }
      await navigator.clipboard.writeText(data.url).catch(() => {});
      toast.success("Square Balance Payment Link copied to clipboard!");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Failed to create balance link."
      );
    } finally {
      setLinkLoading(false);
    }
  };

  return {
    selectedBooking,
    setSelectedBooking,
    drawerNotes,
    setDrawerNotes,
    savingNotes,
    transitioning,
    deskPayDollars,
    setDeskPayDollars,
    recordingPay,
    linkLoading,
    openBookingDrawer,
    handleTransitionStatus,
    handleSaveNotes,
    handleRecordDeskPayment,
    handleCopyBalanceLink,
  };
}

export type BookingDrawerState = ReturnType<typeof useBookingDrawer>;
