export interface RoomOption {
  id: string;
  name: string;
  category: string;
  price_per_night: number;
}

export type TabKey = "rates" | "promos" | "addons" | "vouchers";
