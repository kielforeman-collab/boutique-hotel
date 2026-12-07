import { z } from "zod";

export const HOUSEKEEPING_STATUSES = [
  "clean",
  "dirty",
  "in_progress",
  "inspecting",
  "out_of_service",
] as const;

export type HousekeepingStatus = (typeof HOUSEKEEPING_STATUSES)[number];

export const EMAIL_PROVIDERS = ["outbox_only", "resend"] as const;
export type EmailProviderMode = (typeof EMAIL_PROVIDERS)[number];

export const EMAIL_TEMPLATES = [
  "booking_confirmed",
  "booking_cancelled",
  "pre_arrival",
  "cleaner_turnover",
  "housekeeping_digest",
  "test",
] as const;

export type EmailTemplateKey = (typeof EMAIL_TEMPLATES)[number];

export interface EmailLogRecord {
  id: string;
  booking_id: string | null;
  template: EmailTemplateKey;
  recipient_email: string;
  subject: string;
  provider: string;
  status: "sent" | "logged" | "failed";
  provider_message_id: string | null;
  error_message: string | null;
  created_at: string;
}

export type OccupancyMovement =
  | "back_to_back_turnover"
  | "arriving_today"
  | "departing_today"
  | "in_house"
  | "vacant";

export interface HousekeepingBoardItem {
  roomId: string;
  roomNumber: string;
  roomName: string;
  category: string;
  floorLabel: string;
  housekeepingStatus: HousekeepingStatus;
  housekeepingNotes: string;
  assignedTo: string;
  assignedCleanerEmail: string;
  lastCleaningAlertAt: string | null;
  updatedAt: string | null;
  movement: OccupancyMovement;
  arrivingGuest: {
    bookingId: string;
    confirmationCode: string;
    guestName: string;
    eta: string;
    specialRequests: string;
    status: string;
  } | null;
  departingGuest: {
    bookingId: string;
    confirmationCode: string;
    guestName: string;
    status: string;
  } | null;
  inHouseGuest: {
    bookingId: string;
    confirmationCode: string;
    guestName: string;
    checkOut: string;
    status: string;
  } | null;
  arrivalAtRisk: boolean;
}

export interface HousekeepingBoardSummary {
  totalSuites: number;
  cleanCount: number;
  dirtyCount: number;
  inProgressCount: number;
  inspectingCount: number;
  outOfServiceCount: number;
  arrivalsToday: number;
  departuresToday: number;
  turnoversToday: number;
  arrivalsAtRisk: number;
}

export const UpdateHousekeepingSchema = z.object({
  roomId: z.string().min(1),
  status: z.enum(HOUSEKEEPING_STATUSES),
  assignedTo: z.string().trim().max(80).optional().default(""),
  assignedCleanerEmail: z
    .string()
    .trim()
    .max(160)
    .refine(
      (val) => val === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val),
      { message: "Assigned cleaner email must be a valid email address." }
    )
    .optional()
    .default(""),
  notes: z.string().trim().max(400).optional().default(""),
  notifyCleaner: z.boolean().optional().default(false),
});

export const TriggerBookingEmailSchema = z.object({
  bookingId: z.string().min(1),
  template: z.enum(["booking_confirmed", "pre_arrival"]),
});
