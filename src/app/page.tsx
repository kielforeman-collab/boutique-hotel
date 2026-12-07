/** @format */

import { redirect } from "next/navigation";
import { isLocalDevMode } from "@/lib/localDevMode";
import HotelGuide from "@/components/guide/HotelGuide";
import HeroSection from "@/components/hero/HeroSection";
import FeaturedRooms from "@/components/rooms/FeaturedRooms";

export const dynamic = "force-dynamic";

export default function Home() {
  if (
    !isLocalDevMode() &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    redirect("/setup");
  }

  return (
    <div>
      <HeroSection />
      <FeaturedRooms />
      <HotelGuide />
    </div>
  );
}
