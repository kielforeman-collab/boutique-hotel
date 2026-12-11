"use client";

import Link from "next/link";
import {
  CheckCircle2,
  CreditCard,
  Loader2,
  LogIn,
  LogOut,
  Save,
  UserX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { STATUS_STYLES } from "./calendarTypes";
import type { BookingDrawerState } from "./useBookingDrawer";

export default function BookingDrawer({
  drawer,
}: {
  drawer: BookingDrawerState;
}) {
  const {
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
    handleTransitionStatus,
    handleSaveNotes,
    handleRecordDeskPayment,
    handleCopyBalanceLink,
  } = drawer;

  if (!selectedBooking) return null;

  return (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full border ${
                      (
                        STATUS_STYLES[selectedBooking.status] ??
                        STATUS_STYLES.confirmed
                      ).badge
                    }`}
                  >
                    {(
                      STATUS_STYLES[selectedBooking.status] ??
                      STATUS_STYLES.confirmed
                    ).label}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: selectedBooking.source_color }}
                    />
                    {selectedBooking.source_name}
                  </span>
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-2">
                  {selectedBooking.guest_name}
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedBooking.guest_email || "No email on file"}
                  {selectedBooking.guest_phone
                    ? ` · ${selectedBooking.guest_phone}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Stay Summary */}
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-200 text-xs">
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    Suite
                  </p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {selectedBooking.room_name}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    Stay ({selectedBooking.nights}n)
                  </p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {selectedBooking.check_in} → {selectedBooking.check_out}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    Total / Paid
                  </p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {formatCurrency(
                      selectedBooking.amount_total_cents,
                      selectedBooking.currency
                    )}{" "}
                    /{" "}
                    <span className="text-emerald-700">
                      {formatCurrency(
                        selectedBooking.amount_paid_cents,
                        selectedBooking.currency
                      )}
                    </span>
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase text-slate-400">
                    Balance Due
                  </p>
                  <p className="font-black text-amber-700 mt-0.5">
                    {formatCurrency(
                      Math.max(
                        0,
                        selectedBooking.amount_total_cents -
                          selectedBooking.amount_paid_cents
                      ),
                      selectedBooking.currency
                    )}
                  </p>
                </div>
              </div>

              {/* Front-Desk Lifecycle Actions */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Front-Desk Lifecycle Actions
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  {selectedBooking.status === "pending_payment" && (
                    <Button
                      type="button"
                      disabled={transitioning}
                      onClick={() =>
                        handleTransitionStatus(selectedBooking, "confirmed")
                      }
                      className="col-span-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                    >
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Confirm Reservation
                    </Button>
                  )}

                  {selectedBooking.status === "confirmed" && (
                    <>
                      <Button
                        type="button"
                        disabled={transitioning}
                        onClick={() =>
                          handleTransitionStatus(selectedBooking, "checked_in")
                        }
                        className="rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold"
                      >
                        <LogIn className="h-4 w-4 mr-2" />
                        Check In
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={transitioning}
                        onClick={() =>
                          handleTransitionStatus(selectedBooking, "no_show")
                        }
                        className="rounded-xl border-rose-200 text-rose-700 hover:bg-rose-50 font-bold"
                      >
                        <UserX className="h-4 w-4 mr-2" />
                        Mark No-Show
                      </Button>
                    </>
                  )}

                  {selectedBooking.status === "checked_in" && (
                    <Button
                      type="button"
                      disabled={transitioning}
                      onClick={() =>
                        handleTransitionStatus(selectedBooking, "checked_out")
                      }
                      className="col-span-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold"
                    >
                      <LogOut className="h-4 w-4 mr-2" />
                      Check Out Guest
                    </Button>
                  )}

                  {selectedBooking.status === "no_show" && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={transitioning}
                      onClick={() =>
                        handleTransitionStatus(selectedBooking, "confirmed")
                      }
                      className="col-span-2 rounded-xl border-emerald-200 text-emerald-700 hover:bg-emerald-50 font-bold"
                    >
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Reinstate Reservation
                    </Button>
                  )}
                </div>
              </div>

              {/* Collect Remaining Balance */}
              {selectedBooking.amount_total_cents >
                selectedBooking.amount_paid_cents &&
                selectedBooking.status !== "cancelled" && (
                  <div className="space-y-3 p-4 rounded-2xl border border-amber-200 bg-amber-50/50">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-800">
                      Collect Remaining Balance
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={deskPayDollars}
                        onChange={(e) => setDeskPayDollars(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-amber-200 bg-white text-sm font-bold outline-none"
                      />
                      <Button
                        type="button"
                        disabled={recordingPay}
                        onClick={handleRecordDeskPayment}
                        className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold text-xs shrink-0"
                      >
                        {recordingPay ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          "Mark Desk Paid"
                        )}
                      </Button>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={linkLoading}
                      onClick={() => handleCopyBalanceLink(selectedBooking)}
                      className="w-full rounded-xl bg-white border-amber-200 text-xs font-bold text-slate-800"
                    >
                      {linkLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      ) : (
                        <CreditCard className="h-4 w-4 mr-2 text-amber-600" />
                      )}
                      Generate &amp; Copy Square Balance Link
                    </Button>
                  </div>
                )}

              {/* Internal Front-Desk Notes */}
              <div className="space-y-2">
                <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Internal Front-Desk Notes
                </label>
                <textarea
                  rows={3}
                  value={drawerNotes}
                  onChange={(e) => setDrawerNotes(e.target.value)}
                  placeholder="VIP arrival notes, airport pickup, room preferences..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                  className="rounded-xl font-bold text-xs"
                >
                  {savingNotes ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  ) : (
                    <Save className="h-3.5 w-3.5 mr-1.5" />
                  )}
                  Save Notes
                </Button>
              </div>
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between">
              <span className="text-[10px] font-mono text-slate-400">
                #{selectedBooking.id.slice(0, 8)}
              </span>
              <Link
                href="/admin/bookings"
                className="text-xs font-bold text-amber-700 hover:underline"
              >
                Open Full Ledger &amp; Refunds →
              </Link>
            </div>
          </div>
        </div>
  );
}
