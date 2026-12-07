/** @format */

import { Mail, Phone, MapPin, ArrowUpRight, Crown } from "lucide-react";
import Link from "next/link";
import { getPublicHotelSettings } from "@/lib/services/settingsService";

export default async function Footer() {
  const currentYear = new Date().getFullYear();
  const settings = await getPublicHotelSettings();

  const hotelName = settings.hotel_name || "LuxeStay";
  const splitIdx = Math.ceil(hotelName.length / 2);
  const brandPrefix = hotelName.slice(0, splitIdx);
  const brandAccent = hotelName.slice(splitIdx);

  return (
    <footer className="bg-zinc-950 text-white pt-20 pb-10 px-6 border-t border-white/5">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-16 mb-16">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-6 space-y-6">
            <Link href="/" className="flex items-center gap-2 group">
              <Crown size={20} className="text-amber-500" />
              <span className="text-xl font-serif tracking-[0.2em] uppercase">
                {brandPrefix}
                <span className="text-amber-500">{brandAccent}</span>
              </span>
            </Link>
            <p className="text-zinc-400 text-sm font-light max-w-sm leading-relaxed">
              {settings.hotel_tagline}
            </p>

            {/* Newsletter */}
            <form className="relative max-w-xs pt-4">
              <input
                type="email"
                placeholder="Email Address"
                className="w-full bg-transparent border-b border-white/10 py-2 outline-none focus:border-amber-500 transition-all font-light text-sm"
              />
              <button
                type="button"
                aria-label="Subscribe"
                className="absolute right-0 top-6 text-zinc-500 hover:text-amber-500"
              >
                <ArrowUpRight size={16} />
              </button>
            </form>
          </div>

          {/* Navigation */}
          <div className="lg:col-span-3 space-y-6">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400">
              Navigation
            </h4>
            <ul className="space-y-4">
              <li>
                <Link
                  href="/rooms"
                  className="text-sm text-zinc-500 hover:text-white transition-colors font-light"
                >
                  Luxury Suites
                </Link>
              </li>
              <li>
                <Link
                  href="/guide"
                  className="text-sm text-zinc-500 hover:text-white transition-colors font-light"
                >
                  Hotel Guide
                </Link>
              </li>
              <li>
                <Link
                  href="/profile"
                  className="text-sm text-zinc-500 hover:text-white transition-colors font-light"
                >
                  My Reservations
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Info */}
          <div className="lg:col-span-3 space-y-6">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.3em] text-zinc-400">
              Contact
            </h4>
            <div className="space-y-4">
              {settings.contact_phone && (
                <div className="flex items-center gap-3 text-zinc-400 group">
                  <Phone size={14} className="group-hover:text-amber-500" />
                  <span className="text-xs font-light">
                    {settings.contact_phone}
                  </span>
                </div>
              )}
              {settings.contact_email && (
                <div className="flex items-center gap-3 text-zinc-400 group">
                  <Mail size={14} className="group-hover:text-amber-500" />
                  <span className="text-xs font-light">
                    {settings.contact_email}
                  </span>
                </div>
              )}
              {settings.contact_address && (
                <div className="flex items-center gap-3 text-zinc-400 group">
                  <MapPin size={14} className="group-hover:text-amber-500" />
                  <span className="text-xs font-light">
                    {settings.contact_address}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Line */}
        <div className="pt-8 border-t border-white/5 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-zinc-600">
            © {currentYear} {hotelName} Sanctuary. All Rights Reserved.
          </p>
          <div className="flex items-center gap-2 text-[9px] text-zinc-700 tracking-widest uppercase">
            <span>Privacy</span>
            <span className="text-amber-900">|</span>
            <span>Terms</span>
          </div>
        </div>
      </div>
    </footer>
  );
}