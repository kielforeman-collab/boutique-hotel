/** @format */
"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Accessibility,
  AlertTriangle,
  ArrowLeft,
  Bath,
  BedDouble,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  CigaretteOff,
  Coffee,
  Compass,
  Flame,
  Laptop,
  Link2,
  Loader2,
  Maximize,
  PawPrint,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
  Tv,
  Users,
  Utensils,
  Wifi,
  Wind,
  type LucideIcon,
} from "lucide-react";
import { getRoomById } from "@/lib/services/roomService";
import {
  formatBathrooms,
  formatBedSummary,
  sqftToSqm,
} from "@/lib/services/roomUtils";
import {
  AMENITY_GROUPS,
  AMENITY_MAP,
  type AmenityDefinition,
  type AmenityGroup,
  type SuiteRecord,
} from "@/lib/types/rooms";
import SuiteGalleryLightbox from "@/components/rooms/SuiteGalleryLightbox";

const AMENITY_ICONS: Record<AmenityDefinition["icon"], LucideIcon> = {
  wifi: Wifi,
  tv: Tv,
  wind: Wind,
  coffee: Coffee,
  bath: Bath,
  sparkles: Sparkles,
  utensils: Utensils,
  sun: Sun,
  shield: ShieldCheck,
  accessibility: Accessibility,
  paw: PawPrint,
  bed: BedDouble,
  flame: Flame,
  laptop: Laptop,
};

export default function RoomDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [room, setRoom] = useState<SuiteRecord | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchRoom() {
      if (!params.id) return;
      try {
        const data = await getRoomById(params.id as string);
        setRoom(data);
      } catch (err) {
        console.error("Error fetching room:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchRoom();
  }, [params.id]);

  const groupedAmenities = useMemo(() => {
    if (!room) return [];
    const byGroup = new Map<AmenityGroup, AmenityDefinition[]>();
    const customAmenities: string[] = [];

    for (const key of room.amenities ?? []) {
      const def = AMENITY_MAP.get(key);
      if (def) {
        const list = byGroup.get(def.group) ?? [];
        list.push(def);
        byGroup.set(def.group, list);
      } else if (key.trim()) {
        customAmenities.push(key.replace(/_/g, " "));
      }
    }

    const groups: Array<{
      group: string;
      items: Array<{ key: string; label: string; icon: LucideIcon }>;
    }> = [];

    for (const groupName of AMENITY_GROUPS) {
      const defs = byGroup.get(groupName);
      if (defs && defs.length > 0) {
        groups.push({
          group: groupName,
          items: defs.map((d) => ({
            key: d.key,
            label: d.label,
            icon: AMENITY_ICONS[d.icon] ?? Sparkles,
          })),
        });
      }
    }

    if (customAmenities.length > 0) {
      groups.push({
        group: "Additional Amenities",
        items: customAmenities.map((label) => ({
          key: label,
          label,
          icon: Sparkles,
        })),
      });
    }

    return groups;
  }, [room]);

  const handleBookingRedirect = () => {
    if (!room || room.status !== "active") return;
    const incoming = new URLSearchParams(window.location.search);
    const out = new URLSearchParams();
    const checkIn = incoming.get("checkIn") || incoming.get("checkin");
    const checkOut = incoming.get("checkOut") || incoming.get("checkout");
    const source = incoming.get("source");
    if (checkIn) out.set("checkIn", checkIn);
    if (checkOut) out.set("checkOut", checkOut);
    if (source) out.set("source", source);
    const qs = out.toString();
    router.push(qs ? `/checkout/${room.id}?${qs}` : `/checkout/${room.id}`);
  };

  if (loading) return <LoadingSkeleton />;
  if (!room) return <NotFoundState />;

  const isBookable = room.status === "active";
  const bedSummary = formatBedSummary(room.bed_configuration);
  const bathSummary = formatBathrooms(room.bathrooms);
  const sizeSqm = sqftToSqm(room.size_sqft);
  const guestSummary =
    room.max_children > 0
      ? `${room.max_adults} Adults · ${room.max_children} Kids`
      : `Up to ${room.max_adults} ${room.max_adults === 1 ? "Guest" : "Guests"}`;

  return (
    <main className="min-h-screen bg-[#fafafa] pt-28 pb-24 text-slate-900">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        {/* Top Navigation & Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
          <button
            type="button"
            onClick={() => router.back()}
            className="flex items-center gap-2 text-slate-500 hover:text-amber-700 transition-all group font-bold text-[10px] uppercase tracking-[0.2em]"
          >
            <ArrowLeft className="h-4 w-4 group-hover:-translate-x-1 transition-transform" />
            Back to Collection
          </button>

          {room.status === "active" ? (
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-emerald-700 bg-emerald-50 border border-emerald-100 px-4 py-2 rounded-full">
              <Sparkles size={14} />
              Available for Booking
            </div>
          ) : room.status === "out_of_service" ? (
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-amber-800 bg-amber-50 border border-amber-200 px-4 py-2 rounded-full">
              <AlertTriangle size={14} />
              Temporarily Out of Service
            </div>
          ) : (
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-slate-600 bg-slate-100 border border-slate-200 px-4 py-2 rounded-full">
              Draft Preview
            </div>
          )}
        </div>

        {/* Multi-Photo Bento Hero + Full-Screen Lightbox */}
        <SuiteGalleryLightbox
          suiteName={room.name}
          images={room.images}
          fallbackCoverUrl={room.image_url}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left Column: Narrative, Badges, Highlights, Amenities, Adjoining */}
          <section className="lg:col-span-7 space-y-8">
            {/* Overview & Policies Card */}
            <div className="space-y-7 bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-100 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-amber-500">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} size={14} className="fill-current" />
                  ))}
                  <span className="text-[10px] font-bold text-slate-400 ml-2 uppercase tracking-widest">
                    Signature Boutique Sanctuary
                  </span>
                </div>

                {room.room_number && (
                  <span className="text-[10px] font-black uppercase tracking-widest text-slate-500 bg-slate-100 px-3 py-1 rounded-full">
                    Suite #{room.room_number}
                  </span>
                )}
              </div>

              <div className="space-y-4">
                <h2 className="text-2xl font-serif font-bold text-slate-900">
                  The Suite Experience
                </h2>
                {room.short_description && (
                  <p className="text-base font-medium text-amber-900/90 leading-relaxed">
                    {room.short_description}
                  </p>
                )}
                <p className="text-slate-600 leading-relaxed text-base sm:text-lg">
                  {room.description ||
                    "Step into a world where West Coast elegance meets effortless comfort. Every detail of this suite is thoughtfully curated for a restorative stay."}
                </p>
              </div>

              {/* Property & Policy Badges */}
              <div className="flex flex-wrap gap-2.5 pt-4 border-t border-slate-100">
                {room.view_type && (
                  <PolicyBadge icon={Compass} label={room.view_type} />
                )}
                {room.floor_label && (
                  <PolicyBadge icon={Building2} label={room.floor_label} />
                )}
                {room.pet_friendly && (
                  <PolicyBadge icon={PawPrint} label="Pet-Friendly" tone="amber" />
                )}
                {room.accessible && (
                  <PolicyBadge
                    icon={Accessibility}
                    label="Wheelchair Accessible"
                    tone="emerald"
                  />
                )}
                {!room.smoking_allowed && (
                  <PolicyBadge icon={CigaretteOff} label="100% Smoke-Free" />
                )}
                {room.min_nights > 1 && (
                  <PolicyBadge
                    icon={CalendarClock}
                    label={`Min ${room.min_nights}-Night Stay`}
                    tone="amber"
                  />
                )}
              </div>
            </div>

            {/* Signature Highlights */}
            {room.highlights && room.highlights.length > 0 && (
              <div className="bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-5">
                <div className="flex items-center gap-2 text-amber-700">
                  <Sparkles size={16} />
                  <h3 className="text-xs font-black uppercase tracking-[0.2em]">
                    Signature Highlights
                  </h3>
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {room.highlights.map((item, idx) => (
                    <li
                      key={`${item}-${idx}`}
                      className="flex items-start gap-3 p-3.5 rounded-2xl bg-amber-50/50 border border-amber-100/80"
                    >
                      <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                      <span className="text-sm font-medium text-slate-800 leading-snug">
                        {item}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Grouped Suite Amenities */}
            {groupedAmenities.length > 0 && (
              <div className="bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-8">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-700 mb-1">
                    Curated In-Suite Comforts
                  </p>
                  <h3 className="text-2xl font-serif font-bold text-slate-900">
                    Suite Amenities
                  </h3>
                </div>

                <div className="space-y-7">
                  {groupedAmenities.map((section) => (
                    <div
                      key={section.group}
                      className="space-y-3.5 pt-5 first:pt-0 border-t first:border-t-0 border-slate-100"
                    >
                      <h4 className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                        {section.group}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {section.items.map((amenity) => {
                          const Icon = amenity.icon;
                          return (
                            <div
                              key={amenity.key}
                              className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50/70 border border-slate-100 hover:bg-white hover:border-amber-200 transition-colors"
                            >
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white border border-slate-100 text-amber-700 shadow-xs">
                                <Icon className="h-4 w-4" strokeWidth={1.8} />
                              </div>
                              <span className="text-sm font-medium text-slate-800">
                                {amenity.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Adjoining Suites */}
            {room.connected_rooms && room.connected_rooms.length > 0 && (
              <div className="bg-white p-8 sm:p-10 rounded-[2.5rem] border border-slate-100 shadow-sm space-y-4">
                <div className="flex items-center gap-2 text-amber-700">
                  <Link2 size={16} />
                  <span className="text-[11px] font-black uppercase tracking-widest">
                    Adjoining Suites Available
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  Traveling with family or a larger group? This suite connects
                  directly with the following neighbouring suite
                  {room.connected_rooms.length > 1 ? "s" : ""}.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {room.connected_rooms.map((conn) => (
                    <Link
                      key={conn.id}
                      href={`/rooms/${conn.slug || conn.id}`}
                      className="flex items-center justify-between p-4 rounded-2xl bg-amber-50/70 border border-amber-100 hover:border-amber-300 transition-all group"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900 group-hover:text-amber-700">
                          {conn.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {conn.connection_note}
                          {typeof conn.price_per_night === "number" &&
                          conn.price_per_night > 0
                            ? ` · CA$${conn.price_per_night}/night`
                            : ""}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-amber-600 group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Sticky Booking Card */}
          <section className="lg:col-span-5 lg:sticky lg:top-28">
            <div className="bg-white rounded-[2.5rem] sm:rounded-[3rem] p-8 sm:p-10 shadow-2xl shadow-slate-200 border border-slate-100 relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-amber-50 rounded-full blur-3xl opacity-60" />

              <div className="relative">
                <div className="flex flex-wrap items-center gap-2 mb-5">
                  <span className="inline-block bg-amber-100 text-amber-800 px-4 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest">
                    {room.category || "Luxury Suite"}
                  </span>
                  {room.view_type && (
                    <span className="inline-block bg-slate-100 text-slate-600 px-3.5 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                      {room.view_type}
                    </span>
                  )}
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif text-slate-900 mb-6 leading-tight">
                  {room.name}
                </h1>

                {/* Dynamic 2x2 Suite Specs Grid */}
                <div className="grid grid-cols-2 gap-4 mb-8 py-6 border-y border-slate-100">
                  <SpecItem
                    icon={Users}
                    title="Occupancy"
                    value={guestSummary}
                  />
                  <SpecItem
                    icon={BedDouble}
                    title="Bedding"
                    value={bedSummary}
                  />
                  <SpecItem
                    icon={Maximize}
                    title="Suite Area"
                    value={`${room.size_sqft.toLocaleString()} sq ft (${sizeSqm} m²)`}
                  />
                  <SpecItem
                    icon={Bath}
                    title="Bathroom"
                    value={bathSummary}
                  />
                </div>

                {/* Pricing & Booking CTA */}
                <div className="space-y-7">
                  <div className="flex items-end justify-between gap-4">
                    <div>
                      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">
                        Price Per Night
                      </p>
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-5xl sm:text-6xl font-black text-slate-950">
                          CA${room.price_per_night}
                        </span>
                        <span className="text-slate-400 font-bold uppercase text-xs">
                          /CAD
                        </span>
                      </div>
                    </div>
                  </div>

                  {room.min_nights > 1 && (
                    <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-100 rounded-xl px-4 py-2.5">
                      Minimum stay of {room.min_nights} nights applies to this
                      suite (up to {room.max_nights} nights online).
                    </p>
                  )}

                  {isBookable ? (
                    <button
                      type="button"
                      onClick={handleBookingRedirect}
                      className="w-full bg-slate-950 hover:bg-amber-600 text-white py-6 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] transition-all shadow-xl shadow-slate-200 flex items-center justify-center gap-3 group"
                    >
                      RESERVE THIS SUITE
                      <ChevronRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                  ) : (
                    <div className="space-y-3">
                      <button
                        type="button"
                        disabled
                        className="w-full bg-slate-200 text-slate-500 py-6 rounded-2xl font-black text-[11px] uppercase tracking-[0.2em] cursor-not-allowed"
                      >
                        TEMPORARILY UNAVAILABLE
                      </button>
                      <p className="text-xs text-slate-500 text-center">
                        This suite is currently{" "}
                        {room.status === "out_of_service"
                          ? "undergoing scheduled maintenance"
                          : "in draft preview"}
                        . Please explore our other available suites.
                      </p>
                    </div>
                  )}

                  <div className="space-y-3 pt-1">
                    <Benefit icon={ShieldCheck} text="Best Direct Rate Guarantee" />
                    <Benefit
                      icon={CheckCircle2}
                      text="Free cancellation before 24h"
                    />
                    {room.pet_friendly && (
                      <Benefit
                        icon={PawPrint}
                        text="Pet-friendly sanctuary welcome"
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function SpecItem({
  icon: Icon,
  title,
  value,
}: {
  icon: LucideIcon;
  title: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
        <Icon className="h-4 w-4" strokeWidth={2.2} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
          {title}
        </p>
        <p className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">
          {value}
        </p>
      </div>
    </div>
  );
}

function PolicyBadge({
  icon: Icon,
  label,
  tone = "neutral",
}: {
  icon: LucideIcon;
  label: string;
  tone?: "neutral" | "amber" | "emerald";
}) {
  const styles =
    tone === "amber"
      ? "bg-amber-50 text-amber-800 border-amber-100"
      : tone === "emerald"
        ? "bg-emerald-50 text-emerald-800 border-emerald-100"
        : "bg-slate-50 text-slate-700 border-slate-200/80";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${styles}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {label}
    </span>
  );
}

function Benefit({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex items-center gap-3 text-slate-500">
      <Icon size={14} className="text-emerald-600 shrink-0" />
      <span className="text-[10px] font-bold uppercase tracking-wider">
        {text}
      </span>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-6">
      <div className="relative">
        <Loader2 className="h-10 w-10 animate-spin text-amber-600" />
        <div className="absolute inset-0 blur-xl bg-amber-200/50 animate-pulse" />
      </div>
      <p className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 animate-pulse">
        Entering Sanctuary
      </p>
    </div>
  );
}

function NotFoundState() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white px-6 text-center">
      <h2 className="text-4xl font-serif mb-6 italic">Sanctuary not found</h2>
      <Link
        href="/rooms"
        className="bg-slate-950 text-white px-10 py-5 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-transform hover:scale-105"
      >
        Return to Gallery
      </Link>
    </div>
  );
}