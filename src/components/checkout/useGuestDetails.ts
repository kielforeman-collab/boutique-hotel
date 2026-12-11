/** @format */
"use client";

import { useMemo, useState } from "react";
import {
  ARRIVAL_TIME_OPTIONS,
  GuestDetailsSchema,
  type GuestDetailsInput,
} from "@/lib/services/guestBookingUtils";

export type GuestValidation = ReturnType<typeof GuestDetailsSchema.safeParse>;

/**
 * Guest contact details & special requests state for checkout
 * (frictionless guest checkout without OAuth), plus the validated
 * payload sent to the payment APIs.
 */
export function useGuestDetails(initial: { adults: number; children: number }) {
  const [guestName, setGuestName] = useState("");
  const [guestEmail, setGuestEmail] = useState("");
  const [guestPhone, setGuestPhone] = useState("");
  const [adults, setAdults] = useState(initial.adults);
  const [children, setChildren] = useState(initial.children);
  const [estimatedArrivalTime, setEstimatedArrivalTime] = useState<string>(
    ARRIVAL_TIME_OPTIONS[0]
  );
  const [specialRequests, setSpecialRequests] = useState("");

  const guestDetailsPayload = useMemo<GuestDetailsInput>(
    () => ({
      guestName: guestName.trim(),
      guestEmail: guestEmail.trim(),
      guestPhone: guestPhone.trim(),
      adults,
      children,
      estimatedArrivalTime,
      specialRequests: specialRequests.trim(),
    }),
    [
      guestName,
      guestEmail,
      guestPhone,
      adults,
      children,
      estimatedArrivalTime,
      specialRequests,
    ]
  );

  const guestValidation = useMemo(
    () => GuestDetailsSchema.safeParse(guestDetailsPayload),
    [guestDetailsPayload]
  );

  return {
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
    guestDetailsPayload,
    guestValidation,
  };
}

export type GuestDetailsState = ReturnType<typeof useGuestDetails>;
