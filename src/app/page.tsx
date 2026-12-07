/** @format */

import { redirect } from "next/navigation";
import { isLocalDevMode } from "@/lib/localDevMode";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import HotelGuide from "@/components/guide/HotelGuide";
import HeroSection from "@/components/hero/HeroSection";
import FeaturedRooms from "@/components/rooms/FeaturedRooms";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (
    !isLocalDevMode() &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    redirect("/setup");
  }

  const settings = await getPublicHotelSettings();

  return (
    <div>
      <HeroSection
        hotelName={settings.hotel_name}
        contactAddress={settings.contact_address}
        checkinHour={settings.checkin_hour}
        checkoutHour={settings.checkout_hour}
      />
      <FeaturedRooms />
      <HotelGuide />
    </div>
  );
}
