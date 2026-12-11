/** @format */
import type {
  ActiveSquarePublicConfig,
  StayPricingBreakdown,
} from "@/lib/types/payments";
import type {
  DynamicPricingSummary,
  StayAddonRecord,
} from "@/lib/types/revenue";
import type { RatePlanKey } from "@/lib/services/ratePlanUtils";

export interface RatePlanQuote {
  key: RatePlanKey;
  label: string;
  badge: string;
  description: string;
  isRefundable: boolean;
  requiresFullPayment: boolean;
  totalCents: number;
  nightlyRateCents: number;
}

export interface RoomSnapshot {
  id: string;
  name: string;
  image_url: string;
  price_per_night: number;
  category?: string;
  min_nights?: number;
  max_nights?: number;
  max_adults?: number;
  max_children?: number;
  capacity?: number;
}

export interface AvailabilityResponse {
  room: RoomSnapshot;
  available: boolean;
  dateError: string | null;
  blockedRanges: Array<{ checkIn: string; checkOut: string }>;
  pricing: StayPricingBreakdown;
  dynamicPricing?: DynamicPricingSummary;
  ratePlanQuotes?: RatePlanQuote[];
  availableAddons?: StayAddonRecord[];
  policy: {
    currency: string;
    timezone: string;
    checkinHour: number;
    checkoutHour: number;
    freeCancellationHours: number;
    requireOneNightDeposit: boolean;
    allowFullPaymentAtCheckout: boolean;
  };
  square: ActiveSquarePublicConfig;
}
