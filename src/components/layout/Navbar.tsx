/** @format */

import { createClient } from "@/utils/supabase/server";
import { isLocalDevMode } from "@/lib/localDevMode";
import { getPublicHotelSettings } from "@/lib/services/settingsService";
import NavbarClient from "./NavbarClient";

export default async function Navbar() {
  const settings = await getPublicHotelSettings();
  const hotelName = settings.hotel_name || "Pender & Silk";

  if (
    !isLocalDevMode() &&
    (!process.env.NEXT_PUBLIC_SUPABASE_URL ||
      !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
  ) {
    return <NavbarClient user={null} isAdmin={false} hotelName={hotelName} />;
  }

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  let isAdmin = false;

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();

    isAdmin = profile?.role === "admin";
  }

  const safeUser = user
    ? {
        email: user.email ?? null,
        avatarUrl:
          typeof user.user_metadata?.avatar_url === "string"
            ? user.user_metadata.avatar_url
            : typeof user.user_metadata?.picture === "string"
              ? user.user_metadata.picture
              : null,
      }
    : null;

  return <NavbarClient user={safeUser} isAdmin={isAdmin} hotelName={hotelName} />;
}