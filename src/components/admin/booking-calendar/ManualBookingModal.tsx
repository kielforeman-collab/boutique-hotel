"use client";

import { Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import type { BookingSourceRecord } from "@/lib/types/pms";
import type { CalendarRoomItem } from "./calendarTypes";
import type { ManualBookingState } from "./useManualBooking";

export default function ManualBookingModal({
  initialRooms,
  sources,
  manual,
}: {
  initialRooms: CalendarRoomItem[];
  sources: BookingSourceRecord[];
  manual: ManualBookingState;
}) {
  const {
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
    handleCreateManualBooking,
  } = manual;

  if (!showBookingModal) return null;

  return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4 overflow-y-auto">
          <form
            onSubmit={handleCreateManualBooking}
            className="w-full max-w-lg bg-white rounded-3xl p-6 md:p-8 shadow-2xl border border-slate-200 space-y-4 my-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-amber-600">
                  Front-Desk Reservation
                </p>
                <h2 className="text-xl font-black text-slate-900">
                  Create Walk-In / Phone Booking
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-700">Suite</label>
                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(e.target.value)}
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  {initialRooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — CA${r.price_per_night}/night
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Check-In
                </label>
                <input
                  type="date"
                  value={newCheckIn}
                  onChange={(e) => setNewCheckIn(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Check-Out
                </label>
                <input
                  type="date"
                  value={newCheckOut}
                  onChange={(e) => setNewCheckOut(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Guest Full Name *
                </label>
                <input
                  type="text"
                  value={newGuestName}
                  onChange={(e) => setNewGuestName(e.target.value)}
                  placeholder="Alex Mercer"
                  required
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Booking Source
                </label>
                <select
                  value={newSourceId}
                  onChange={(e) => setNewSourceId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  {sources
                    .filter((s) => s.is_active)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Guest Email
                </label>
                <input
                  type="email"
                  value={newGuestEmail}
                  onChange={(e) => setNewGuestEmail(e.target.value)}
                  placeholder="guest@example.ca"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Guest Phone
                </label>
                <input
                  type="text"
                  value={newGuestPhone}
                  onChange={(e) => setNewGuestPhone(e.target.value)}
                  placeholder="+1 (604) 555-0142"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Desk Payment Status
                </label>
                <select
                  value={newPaymentMode}
                  onChange={(e) =>
                    setNewPaymentMode(
                      e.target.value as
                        | "unpaid"
                        | "deposit_collected"
                        | "paid_in_full"
                    )
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
                >
                  <option value="deposit_collected">
                    1-Night Deposit Collected
                  </option>
                  <option value="paid_in_full">Paid in Full at Desk</option>
                  <option value="unpaid">Unpaid (Pay at Check-In)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Corporate / Agency Ref (Optional)
                </label>
                <input
                  type="text"
                  value={newSourceNote}
                  onChange={(e) => setNewSourceNote(e.target.value)}
                  placeholder="e.g., Pacific Travel #402"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label className="text-xs font-bold text-slate-700">
                  Internal Notes
                </label>
                <input
                  type="text"
                  value={newInternalNotes}
                  onChange={(e) => setNewInternalNotes(e.target.value)}
                  placeholder="Late arrival, feather-free pillows..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
                />
              </div>
            </div>

            {manualBookingPricing && (
              <div className="rounded-2xl bg-slate-900 text-white p-4 text-xs flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    Tax-Inclusive Total ({manualBookingPricing.nights} nights)
                  </p>
                  <p className="text-slate-300 mt-0.5">
                    Includes{" "}
                    {formatCurrency(
                      manualBookingPricing.taxCents +
                        manualBookingPricing.feeCents,
                      manualBookingPricing.currency
                    )}{" "}
                    in taxes &amp; fees
                  </p>
                </div>
                <p className="text-xl font-black">
                  {formatCurrency(
                    manualBookingPricing.totalCents,
                    manualBookingPricing.currency
                  )}
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowBookingModal(false)}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={creatingBooking}
                className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold"
              >
                {creatingBooking && (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                )}
                Confirm Reservation
              </Button>
            </div>
          </form>
        </div>
  );
}
