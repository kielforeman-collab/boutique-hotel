/** @format */
"use client";

import Link from "next/link";
import { AlertTriangle, LogIn, User } from "lucide-react";
import { ARRIVAL_TIME_OPTIONS } from "@/lib/services/guestBookingUtils";
import type { validateSuiteOccupancy } from "@/lib/services/guestBookingUtils";
import type { RoomSnapshot } from "@/components/checkout/checkoutTypes";
import type { GuestDetailsState } from "@/components/checkout/useGuestDetails";

interface GuestDetailsSectionProps {
  guest: GuestDetailsState;
  room: RoomSnapshot;
  user: { id: string; email?: string } | null;
  loginReturnHref: string;
  occupancyCheck: ReturnType<typeof validateSuiteOccupancy>;
}

export function GuestDetailsSection({
  guest,
  room,
  user,
  loginReturnHref,
  occupancyCheck,
}: GuestDetailsSectionProps) {
  const {
    guestName,
    setGuestName,
    guestEmail,
    setGuestEmail,
    guestPhone,
    setGuestPhone,
    adults,
    setAdults,
    children,
    setChildren,
    estimatedArrivalTime,
    setEstimatedArrivalTime,
    specialRequests,
    setSpecialRequests,
  } = guest;

  return (
<>
    {/* 2. Guest Details & Special Requests (No Account Required) */}
    <section className="bg-surface-container-lowest rounded-md p-6 md:p-8 border border-outline-variant space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-secondary-container p-2 rounded-sm text-secondary">
            <User size={18} />
          </div>
          <div>
            <h2 className="font-headline text-headline-md text-on-surface">
              Guest Details &amp; Requests
            </h2>
            <p className="font-label text-[10px] uppercase text-on-surface-variant">
              No account required — confirmation code issued immediately
            </p>
          </div>
        </div>

        {!user && (
          <Link
            href={loginReturnHref}
            className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase text-primary hover:text-secondary transition-colors"
          >
            <LogIn className="h-3.5 w-3.5" />
            Returning guest? Sign in
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="guest-name"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Primary Guest Full Name *
          </label>
          <input
            id="guest-name"
            type="text"
            required
            placeholder="e.g. Claire Tremblay"
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="guest-email"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Email Address (for receipt &amp; lookup) *
          </label>
          <input
            id="guest-email"
            type="email"
            required
            placeholder="you@example.ca"
            value={guestEmail}
            onChange={(e) => setGuestEmail(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="guest-phone"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Mobile Phone *
          </label>
          <input
            id="guest-phone"
            type="tel"
            required
            placeholder="+1 604 555 0199"
            value={guestPhone}
            onChange={(e) => setGuestPhone(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="arrival-time"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Estimated Arrival Time
          </label>
          <select
            id="arrival-time"
            value={estimatedArrivalTime}
            onChange={(e) => setEstimatedArrivalTime(e.target.value)}
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          >
            {ARRIVAL_TIME_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="guest-adults"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Adults (Max {room.max_adults ?? room.capacity ?? 2})
          </label>
          <input
            id="guest-adults"
            type="number"
            min={1}
            max={room.max_adults ?? room.capacity ?? 2}
            value={adults}
            onChange={(e) =>
              setAdults(Math.max(1, Number(e.target.value) || 1))
            }
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
          />
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="guest-children"
            className="font-label text-[10px] uppercase text-on-surface-variant block"
          >
            Children (Max {room.max_children ?? 0})
          </label>
          <input
            id="guest-children"
            type="number"
            min={0}
            max={room.max_children ?? 0}
            disabled={(room.max_children ?? 0) === 0}
            value={children}
            onChange={(e) =>
              setChildren(Math.max(0, Number(e.target.value) || 0))
            }
            className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary disabled:opacity-50"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="special-requests"
          className="font-label text-[10px] uppercase text-on-surface-variant block"
        >
          Special Requests (Optional)
        </label>
        <textarea
          id="special-requests"
          rows={3}
          maxLength={600}
          placeholder="Pillow preferences, dietary notes, anniversary setup, accessibility needs, or YVR transfer inquiry..."
          value={specialRequests}
          onChange={(e) => setSpecialRequests(e.target.value)}
          className="w-full rounded-sm border border-outline-variant bg-surface-bright px-3.5 py-2.5 font-body text-body-md text-on-surface focus:outline-none focus:border-primary"
        />
      </div>

      {!occupancyCheck.ok && (
        <div className="flex items-center gap-2.5 rounded-sm bg-error-container border border-error/30 p-3 text-xs text-on-error-container">
          <AlertTriangle className="h-4 w-4 text-error shrink-0" />
          <span>{occupancyCheck.error}</span>
        </div>
      )}
    </section>
    </>
  );
}
