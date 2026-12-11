export type EditorTab = "details" | "gallery" | "amenities" | "policies";

export interface OtherSuiteSummary {
  id: string;
  name: string;
  category: string;
  price_per_night: number;
  status: string;
}
