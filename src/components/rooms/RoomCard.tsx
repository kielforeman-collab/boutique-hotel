import Image from "next/image";
import Link from "next/link";
import {
  Users,
  BedDouble,
  Maximize,
  ArrowUpRight,
  Camera,
  Compass,
} from "lucide-react";
import type { SuiteRecord } from "@/lib/types/rooms";
import { formatBedSummary } from "@/lib/services/roomUtils";

type RoomCardInput = Pick<
  SuiteRecord,
  "id" | "name" | "price_per_night" | "category" | "image_url"
> &
  Partial<
    Omit<
      SuiteRecord,
      "id" | "name" | "price_per_night" | "category" | "image_url"
    >
  >;

export default function RoomCard({ room }: { room: RoomCardInput }) {
  const guestCapacity =
    room.capacity ??
    (room.max_adults ? room.max_adults + (room.max_children ?? 0) : 2);
  const bedLabel =
    room.bed_configuration && room.bed_configuration.length > 0
      ? formatBedSummary(room.bed_configuration)
      : "1 King Bed";
  const sizeSqft = room.size_sqft && room.size_sqft > 0 ? room.size_sqft : 480;
  const photoCount = room.images?.length ?? 0;
  const detailHref = `/rooms/${room.slug || room.id}`;

  return (
    <div className="group bg-white rounded-3xl overflow-hidden shadow-lg shadow-zinc-200/40 hover:shadow-2xl hover:shadow-amber-200/30 border border-zinc-100/80 transition-all duration-500 ease-out flex flex-col h-full transform hover:-translate-y-2">
      {/* Image Section */}
      <Link
        href={detailHref}
        className="relative h-80 sm:h-72 lg:h-80 w-full overflow-hidden block"
      >
        <Image
          src={room.image_url || "/placeholder-room.jpg"}
          alt={room.name}
          fill
          className="object-cover transition-transform duration-1000 group-hover:scale-110"
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          priority={false}
        />

        {/* Gradient Overlay on Hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

        {/* Top Badges: View Type / Status / Photo Count */}
        <div className="absolute top-4 left-4 right-4 flex items-start justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {room.status === "out_of_service" && (
              <span className="rounded-full bg-amber-600/95 backdrop-blur-md px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                Out of Service
              </span>
            )}
            {room.view_type && (
              <span className="inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-md px-3 py-1 text-[10px] font-semibold text-white">
                <Compass className="h-3 w-3 text-amber-300" />
                {room.view_type}
              </span>
            )}
          </div>

          {photoCount > 1 && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/90 backdrop-blur-md px-2.5 py-1 text-[10px] font-bold text-zinc-800 shadow-sm">
              <Camera className="h-3 w-3 text-amber-700" />
              {photoCount}
            </span>
          )}
        </div>

        {/* Price Badge + Arrow */}
        <div className="absolute bottom-5 left-5 right-5 flex justify-between items-center">
          <div className="bg-white/95 backdrop-blur-md px-5 py-3 rounded-2xl shadow-md border border-amber-100/50">
            <span className="text-2xl font-extrabold text-amber-700">
              CA${room.price_per_night}
            </span>
            <span className="text-xs font-semibold text-zinc-500 uppercase ml-1.5 tracking-wide">
              /night
            </span>
          </div>

          <div className="bg-amber-600/90 backdrop-blur-md p-3 rounded-full text-white opacity-0 translate-y-6 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-500 shadow-lg">
            <ArrowUpRight className="h-5 w-5" strokeWidth={2.5} />
          </div>
        </div>
      </Link>

      {/* Content Section */}
      <div className="p-7 lg:p-8 flex flex-col flex-grow">
        <div className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-amber-600/80 mb-2">
            {room.category || "Signature Suite"}
          </p>
          <h3 className="text-2xl lg:text-2.5xl font-semibold text-zinc-900 group-hover:text-amber-800 transition-colors duration-300 leading-tight">
            {room.name}
          </h3>
          {room.short_description && (
            <p className="mt-2.5 text-sm text-zinc-500 line-clamp-2 leading-relaxed">
              {room.short_description}
            </p>
          )}
        </div>

        {/* Real Suite Specs */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 py-4 border-y border-zinc-100 mb-6">
          <div className="flex items-center gap-1.5 text-zinc-600">
            <Users className="h-4 w-4 text-amber-600/80 shrink-0" strokeWidth={2} />
            <span className="text-xs font-medium">
              {guestCapacity} {guestCapacity === 1 ? "Guest" : "Guests"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-zinc-600 min-w-0">
            <BedDouble
              className="h-4 w-4 text-amber-600/80 shrink-0"
              strokeWidth={2}
            />
            <span className="text-xs font-medium truncate">{bedLabel}</span>
          </div>
          <div className="flex items-center gap-1.5 text-zinc-600">
            <Maximize
              className="h-4 w-4 text-amber-600/80 shrink-0"
              strokeWidth={2}
            />
            <span className="text-xs font-medium">
              {sizeSqft.toLocaleString()} sq ft
            </span>
          </div>
        </div>

        {/* CTA Button */}
        <Link href={detailHref} className="mt-auto">
          <button
            type="button"
            className="w-full bg-gradient-to-r from-amber-700 to-amber-600 hover:from-amber-800 hover:to-amber-700 text-white py-4 rounded-2xl font-semibold text-sm tracking-wider uppercase transition-all duration-300 shadow-md hover:shadow-lg hover:shadow-amber-300/40 active:scale-[0.98] flex items-center justify-center gap-2 group/btn"
          >
            View Suite Experience
            <ArrowUpRight className="h-4 w-4 group-hover/btn:translate-x-1 transition-transform" />
          </button>
        </Link>
      </div>
    </div>
  );
}