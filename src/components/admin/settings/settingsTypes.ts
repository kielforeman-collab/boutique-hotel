import type { Dispatch, SetStateAction } from "react";
import type {
  PublicHotelSettings,
  SecretHints,
} from "@/lib/types/payments";

export type TabKey = "square" | "taxes" | "policy" | "methods" | "email" | "branding";

export interface SquareLocationOption {
  id: string;
  name: string;
  currency: string;
  status: string;
  country: string;
}

export type SetSettings = Dispatch<SetStateAction<PublicHotelSettings>>;
export type SetSecretHints = Dispatch<SetStateAction<SecretHints>>;
