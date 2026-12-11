/** @format */
"use client";

import type { Dispatch, SetStateAction } from "react";
import { AlertTriangle, Calendar } from "lucide-react";
import AvailabilityDatePicker from "@/components/rooms/AvailabilityDatePicker";
import WaitlistInlineForm from "@/components/rooms/WaitlistInlineForm";
import { formatShortDisplayDate } from "@/lib/services/searchUtils";
import type {
  AvailabilityResponse,
  RoomSnapshot,
} from "@/components/checkout/checkoutTypes";

function formatHour(hour: number): string {
  const period = hour >= 12 ? "PM" : "AM";
  const h = hour % 12 === 0 ? 12 : hour % 12;
  return `${h}:00 ${period}`;
}

interface StayDatesSectionProps {
  data: AvailabilityResponse;
  room: RoomSnapshot;
  policy: AvailabilityResponse["policy"];
  checkIn: string;
  checkOut: string;
  setCheckIn: Dispatch<SetStateAction<string>>;
  setCheckOut: Dispatch<SetStateAction<string>>;
  datesSelected: boolean;
  refreshing: boolean;
  currency: string;
  guestName: string;
  guestEmail: string;
}

export function StayDatesSection({
  data,
  room,
  policy,
  checkIn,
  checkOut,
  setCheckIn,
  setCheckOut,
  datesSelected,
  refreshing,
  currency,
  guestName,
  guestEmail,
}: StayDatesSectionProps) {
  return (
<>
    {/* 1. Stay Details */}
    <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-secondary-container p-2 rounded-sm text-secondary">
            <Calendar size={18} />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Stay Dates
            </h2>
            <p className="font-label text-[10px] uppercase text-on-surface-variant">
              Check-in {formatHour(policy.checkinHour)} · Check-out{" "}
              {formatHour(policy.checkoutHour)} ({policy.timezone})
            </p>
          </div>
        </div>
        {datesSelected && !refreshing && (
          <span
            className={`font-label text-[10px] uppercase px-3 py-1 rounded-full border ${
              data.available && !data.dateError
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-error-container text-on-error-container border-error/30"
            }`}
          >
            {data.available && !data.dateError
              ? "Available"
              : "Unavailable"}
          </span>
        )}
      </div>

      {/* Selected Dates Summary Tiles */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-sm bg-surface-container-low border border-outline-variant px-4 py-3">
          <p className="font-label text-[10px] uppercase text-on-surface-variant">
            Check-In
          </p>
          <p className="font-body text-title-md text-primary mt-0.5 tabular-nums">
            {checkIn ? formatShortDisplayDate(checkIn) : "Select date"}
          </p>
        </div>
        <div className="rounded-sm bg-surface-container-low border border-outline-variant px-4 py-3">
          <p className="font-label text-[10px] uppercase text-on-surface-variant">
            Check-Out
          </p>
          <p className="font-body text-title-md text-primary mt-0.5 tabular-nums">
            {checkOut
              ? formatShortDisplayDate(checkOut)
              : "Select date"}
          </p>
        </div>
      </div>

      {/* Visual 2-Month Blocked-Date Calendar Picker */}
      <div className="rounded-md border border-outline-variant bg-surface-bright p-4 md:p-5">
        <AvailabilityDatePicker
          checkIn={checkIn}
          checkOut={checkOut}
          onChange={({ checkIn: nextIn, checkOut: nextOut }) => {
            setCheckIn(nextIn);
            setCheckOut(nextOut);
          }}
          blockedRanges={data.blockedRanges}
          nightlyRate={room.price_per_night}
          currency={currency}
          minNights={room.min_nights ?? 1}
          maxNights={room.max_nights ?? 60}
          monthsToShow={2}
        />
      </div>

      {data.dateError && (
        <div className="space-y-3">
          <div className="flex items-center gap-3 rounded-sm bg-error-container border border-error/30 p-3.5 font-body text-body-sm text-on-error-container">
            <AlertTriangle className="h-4 w-4 text-error shrink-0" />
            <span>{data.dateError}</span>
          </div>
          <WaitlistInlineForm
            roomId={room.id}
            roomName={room.name}
            checkIn={checkIn}
            checkOut={checkOut}
            defaultName={guestName}
            defaultEmail={guestEmail}
          />
        </div>
      )}
    </section>
    </>
  );
}
