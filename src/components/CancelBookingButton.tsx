/** @format */
"use client";

import { useState } from "react";
import { cancelBooking } from "@/lib/services/bookingAction";
import { formatCurrency } from "@/lib/utils";
import { toast } from "sonner";
import { Trash2, Loader2, AlertTriangle } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

interface CancelButtonProps {
  bookingId: string;
  currency?: string;
  isFreeWindow?: boolean;
  freeCancellationHours?: number;
  estimatedRefundCents?: number;
  retainedDepositCents?: number;
}

export default function CancelBookingButton({
  bookingId,
  currency = "CAD",
  isFreeWindow = true,
  freeCancellationHours = 24,
  estimatedRefundCents = 0,
  retainedDepositCents = 0,
}: CancelButtonProps) {
  const [isCancelling, setIsCancelling] = useState(false);

  const handleCancel = async () => {
    try {
      setIsCancelling(true);
      const result = await cancelBooking(bookingId);

      if (result.success) {
        const refunded = Number(result.refundedCents || 0);
        toast.success("Reservation Cancelled", {
          description:
            refunded > 0
              ? `A refund of ${formatCurrency(refunded, result.currency || currency)} has been initiated via Square.`
              : "Your reservation has been cancelled.",
        });
      } else {
        toast.error("Cancellation Failed", {
          description: result.error,
        });
      }
    } catch {
      toast.error("Unexpected Error", {
        description: "Please try again later or contact support.",
      });
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          disabled={isCancelling}
          className="flex items-center gap-2 text-red-500 hover:bg-red-50 px-4 py-2 rounded-xl transition-all text-[10px] font-black uppercase tracking-widest border border-red-100 disabled:opacity-50 disabled:cursor-not-allowed group"
        >
          {isCancelling ? (
            <Loader2 size={14} className="animate-spin" />
          ) : (
            <Trash2 size={14} className="group-hover:animate-bounce" />
          )}
          {isCancelling ? "Processing..." : "Cancel Reservation"}
        </button>
      </AlertDialogTrigger>

      <AlertDialogContent className="rounded-[2.5rem] border-none shadow-2xl bg-white p-10 max-w-[440px]">
        <AlertDialogHeader className="flex flex-col items-center">
          <div className="h-20 w-20 bg-red-50 rounded-full flex items-center justify-center mb-6">
            <AlertTriangle className="text-red-500" size={40} />
          </div>
          <AlertDialogTitle className="text-2xl font-black text-slate-900 text-center tracking-tight">
            Cancel Reservation?
          </AlertDialogTitle>
          <AlertDialogDescription className="text-slate-500 text-center text-sm font-medium leading-relaxed mt-2">
            {isFreeWindow ? (
              <>
                You are within the free {freeCancellationHours}-hour
                cancellation window.{" "}
                {estimatedRefundCents > 0 ? (
                  <strong className="text-emerald-700">
                    {formatCurrency(estimatedRefundCents, currency)} will be
                    automatically refunded to your original Square payment
                    method.
                  </strong>
                ) : (
                  "No cancellation fee applies."
                )}
              </>
            ) : (
              <>
                Check-in is within {freeCancellationHours} hours. The 1-night
                deposit (
                <strong className="text-slate-800">
                  {formatCurrency(retainedDepositCents, currency)}
                </strong>
                ) is non-refundable.{" "}
                {estimatedRefundCents > 0 ? (
                  <strong className="text-emerald-700">
                    Your remaining pre-paid balance of{" "}
                    {formatCurrency(estimatedRefundCents, currency)} will be
                    refunded automatically.
                  </strong>
                ) : (
                  "No automatic refund applies (contact the front desk for exceptions)."
                )}
              </>
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter className="flex flex-col sm:flex-row gap-3 mt-10 w-full">
          <AlertDialogCancel className="flex-1 rounded-2xl border-slate-100 py-6 font-black text-[10px] uppercase tracking-[0.2em] text-slate-400 hover:bg-slate-50 hover:text-slate-600 transition-all">
            Keep Stay
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleCancel}
            className="flex-1 rounded-2xl bg-red-500 py-6 font-black text-[10px] uppercase tracking-[0.2em] text-white hover:bg-red-600 shadow-xl shadow-red-100 transition-all"
          >
            Confirm Cancel
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}