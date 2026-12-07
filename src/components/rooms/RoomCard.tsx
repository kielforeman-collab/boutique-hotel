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
    <article className="group bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md overflow-hidden transition-colors duration-150 flex flex-col h-full">
      {/* Framed Image Section */}
      <Link
        href={detailHref}
        className="relative aspect-[4/3] w-full overflow-hidden block bg-surface-container p-1.5"
      >
        <div className="relative h-full w-full overflow-hidden rounded-sm">
          <Image
            src={room.image_url || "/placeholder-room.jpg"}
            alt={room.name}
            fill
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
            priority={false}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-primary/40 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />

          {/* Top Metadata Badges */}
          <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {room.status === "out_of_service" && (
                <span className="rounded-sm bg-secondary text-on-secondary px-2.5 py-1 font-label text-[10px] uppercase tracking-wider">
                  Out of Service
                </span>
              )}
              {room.view_type && (
                <span className="inline-flex items-center gap-1 rounded-sm bg-primary/85 backdrop-blur-sm px-2.5 py-1 font-label text-[10px] uppercase tracking-wider text-on-primary">
                  <Compass className="h-3 w-3 text-inverse-primary" />
                  {room.view_type}
                </span>
              )}
            </div>

            {photoCount > 1 && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-sm bg-surface-container-lowest/95 border border-outline-variant px-2 py-0.5 font-label text-[10px] uppercase text-on-surface">
                <Camera className="h-3 w-3 text-secondary" />
                {photoCount}
              </span>
            )}
          </div>

          {/* Nightly Rate Tag */}
          <div className="absolute bottom-3 left-3">
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm border border-outline-variant px-3 py-1.5 rounded-sm">
              <span className="font-headline text-lg text-primary tabular-nums">
                CA${room.price_per_night}
              </span>
              <span className="font-label text-[10px] text-on-surface-variant uppercase ml-1">
                / night
              </span>
            </div>
          </div>
        </div>
      </Link>

      {/* Editorial Content Section */}
      <div className="p-6 flex flex-col flex-grow gap-4">
        <div className="space-y-1.5">
          <p className="font-label text-label-md text-secondary uppercase">
            {room.category || "Heritage Suite"}
          </p>
          <h3 className="font-headline text-headline-md text-on-surface group-hover:text-primary transition-colors leading-snug">
            <Link href={detailHref}>{room.name}</Link>
          </h3>
          {room.short_description && (
            <p className="font-body text-body-sm text-on-surface-variant line-clamp-2 pt-1">
              {room.short_description}
            </p>
          )}
        </div>

        {/* Real Suite Specs */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 border-y border-outline-variant/80">
          <div className="flex items-center gap-1.5 text-on-surface-variant">
            <Users className="h-3.5 w-3.5 text-secondary shrink-0" strokeWidth={1.8} />
            <span className="font-label text-label-sm uppercase tabular-nums">
              {guestCapacity} {guestCapacity === 1 ? "Guest" : "Guests"}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-on-surface-variant min-w-0">
            <BedDouble
              className="h-3.5 w-3.5 text-secondary shrink-0"
              strokeWidth={1.8}
            />
            <span className="font-label text-label-sm uppercase truncate">
              {bedLabel}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-on-surface-variant">
            <Maximize
              className="h-3.5 w-3.5 text-secondary shrink-0"
              strokeWidth={1.8}
            />
            <span className="font-label text-label-sm uppercase tabular-nums">
              {sizeSqft.toLocaleString()} sq ft
            </span>
          </div>
        </div>

        {/* CTA Button */}
        <Link
          href={detailHref}
          className="mt-auto inline-flex items-center justify-center gap-2 w-full rounded-full bg-primary hover:bg-primary-container text-on-primary py-2.5 px-5 font-body text-label-lg transition-colors duration-150"
        >
          <span>View Suite</span>
          <ArrowUpRight className="h-4 w-4" />
        </Link>
      </div>
    </article>
  );
}