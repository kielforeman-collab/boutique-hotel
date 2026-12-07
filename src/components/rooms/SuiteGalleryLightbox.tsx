"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Expand,
  X,
} from "lucide-react";
import {
  ROOM_IMAGE_CATEGORY_LABELS,
  type RoomImageCategory,
  type RoomImageRecord,
} from "@/lib/types/rooms";

interface SuiteGalleryLightboxProps {
  suiteName: string;
  images: RoomImageRecord[];
  fallbackCoverUrl?: string;
}

export default function SuiteGalleryLightbox({
  suiteName,
  images,
  fallbackCoverUrl,
}: SuiteGalleryLightboxProps) {
  const galleryImages = useMemo<RoomImageRecord[]>(() => {
    if (images && images.length > 0) return images;
    const url = fallbackCoverUrl || "/images/placeholder-room.jpg";
    return [
      {
        id: "cover-fallback",
        room_id: "",
        url,
        storage_path: "",
        alt_text: suiteName,
        caption: "",
        category: "bedroom",
        is_cover: true,
        sort_order: 0,
      },
    ];
  }, [images, fallbackCoverUrl, suiteName]);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<
    "all" | RoomImageCategory
  >("all");
  const [activeIndex, setActiveIndex] = useState(0);

  const presentCategories = useMemo(() => {
    const counts = new Map<RoomImageCategory, number>();
    for (const img of galleryImages) {
      counts.set(img.category, (counts.get(img.category) ?? 0) + 1);
    }
    return Array.from(counts.entries());
  }, [galleryImages]);

  const filteredImages = useMemo(() => {
    if (activeCategory === "all") return galleryImages;
    const subset = galleryImages.filter((img) => img.category === activeCategory);
    return subset.length > 0 ? subset : galleryImages;
  }, [galleryImages, activeCategory]);

  const safeIndex = Math.min(
    Math.max(0, activeIndex),
    Math.max(0, filteredImages.length - 1)
  );
  const currentImage = filteredImages[safeIndex] ?? galleryImages[0];

  const openAtPhoto = (imageId: string) => {
    setActiveCategory("all");
    const idx = galleryImages.findIndex((img) => img.id === imageId);
    setActiveIndex(idx >= 0 ? idx : 0);
    setLightboxOpen(true);
  };

  const handleCategoryChange = (cat: "all" | RoomImageCategory) => {
    setActiveCategory(cat);
    setActiveIndex(0);
  };

  const goPrev = () => {
    setActiveIndex((prev) =>
      filteredImages.length <= 1
        ? 0
        : (prev - 1 + filteredImages.length) % filteredImages.length
    );
  };

  const goNext = () => {
    setActiveIndex((prev) =>
      filteredImages.length <= 1 ? 0 : (prev + 1) % filteredImages.length
    );
  };

  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightboxOpen(false);
      } else if (e.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          filteredImages.length <= 1
            ? 0
            : (prev - 1 + filteredImages.length) % filteredImages.length
        );
      } else if (e.key === "ArrowRight") {
        setActiveIndex((prev) =>
          filteredImages.length <= 1 ? 0 : (prev + 1) % filteredImages.length
        );
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [lightboxOpen, filteredImages.length]);

  const heroImage = galleryImages[0];
  const sideImages = galleryImages.slice(1, 5);
  const totalCount = galleryImages.length;

  return (
    <>
      {/* Multi-Photo Bento Hero */}
      <div className="relative mb-12">
        {totalCount === 1 ? (
          <button
            type="button"
            onClick={() => openAtPhoto(heroImage.id)}
            className="group relative block w-full overflow-hidden rounded-[2.5rem] shadow-2xl shadow-slate-200/80 aspect-[16/10] max-h-[560px] text-left focus:outline-none focus:ring-2 focus:ring-amber-600"
          >
            <Image
              src={heroImage.url}
              alt={heroImage.alt_text || suiteName}
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-105"
              priority
              sizes="(max-width: 1280px) 100vw, 1280px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
            <span className="absolute bottom-5 right-5 inline-flex items-center gap-2 rounded-full bg-white/95 backdrop-blur-md px-4 py-2.5 text-xs font-bold text-slate-900 shadow-lg transition-transform group-hover:scale-105">
              <Expand className="h-3.5 w-3.5 text-amber-700" />
              View Full Photo
            </span>
          </button>
        ) : totalCount === 2 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-[2.5rem] overflow-hidden shadow-2xl shadow-slate-200/80">
            {galleryImages.slice(0, 2).map((img, i) => (
              <button
                key={img.id}
                type="button"
                onClick={() => openAtPhoto(img.id)}
                className="group relative h-[320px] sm:h-[420px] lg:h-[480px] w-full overflow-hidden text-left focus:outline-none"
              >
                <Image
                  src={img.url}
                  alt={img.alt_text || suiteName}
                  fill
                  className="object-cover transition-transform duration-700 group-hover:scale-105"
                  priority={i === 0}
                  sizes="(max-width: 768px) 100vw, 50vw"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent opacity-60 group-hover:opacity-80 transition-opacity" />
                <span className="absolute top-4 left-4 rounded-full bg-black/55 backdrop-blur-md px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                  {ROOM_IMAGE_CATEGORY_LABELS[img.category]}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-[2.5rem] overflow-hidden shadow-2xl shadow-slate-200/80">
            {/* Primary Cover Image */}
            <button
              type="button"
              onClick={() => openAtPhoto(heroImage.id)}
              className="group relative md:col-span-7 h-[320px] sm:h-[420px] lg:h-[520px] w-full overflow-hidden text-left focus:outline-none"
            >
              <Image
                src={heroImage.url}
                alt={heroImage.alt_text || suiteName}
                fill
                className="object-cover transition-transform duration-700 group-hover:scale-105"
                priority
                sizes="(max-width: 768px) 100vw, 60vw"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/30 via-transparent to-transparent" />
              <span className="absolute top-5 left-5 rounded-full bg-black/55 backdrop-blur-md px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-white">
                {ROOM_IMAGE_CATEGORY_LABELS[heroImage.category]}
              </span>
            </button>

            {/* Right Thumbnail Bento Grid */}
            <div
              className={`md:col-span-5 grid gap-3 ${
                sideImages.length === 2
                  ? "grid-cols-2 md:grid-cols-1 h-[180px] sm:h-[220px] md:h-[420px] lg:h-[520px]"
                  : "grid-cols-2 h-[260px] sm:h-[320px] md:h-[420px] lg:h-[520px]"
              }`}
            >
              {sideImages.map((img, idx) => {
                const spanFullTop = sideImages.length === 3 && idx === 0;
                const isLastTileWithOverflow =
                  idx === sideImages.length - 1 && totalCount > 5;
                return (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => openAtPhoto(img.id)}
                    className={`group relative overflow-hidden w-full h-full text-left focus:outline-none ${
                      spanFullTop ? "col-span-2" : ""
                    }`}
                  >
                    <Image
                      src={img.url}
                      alt={img.alt_text || `${suiteName} photo ${idx + 2}`}
                      fill
                      className="object-cover transition-transform duration-700 group-hover:scale-105"
                      sizes="(max-width: 768px) 50vw, 25vw"
                    />
                    <div className="absolute inset-0 bg-black/10 group-hover:bg-black/25 transition-colors" />
                    <span className="absolute top-3 left-3 rounded-full bg-black/50 backdrop-blur-sm px-2.5 py-1 text-[9px] font-bold uppercase tracking-wider text-white opacity-90">
                      {ROOM_IMAGE_CATEGORY_LABELS[img.category]}
                    </span>
                    {isLastTileWithOverflow && (
                      <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
                        <span className="text-white text-sm font-black uppercase tracking-wider">
                          +{totalCount - 5} More
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Show All Photos Trigger */}
        {totalCount > 1 && (
          <button
            type="button"
            onClick={() => openAtPhoto(heroImage.id)}
            className="absolute bottom-5 right-5 inline-flex items-center gap-2 rounded-full bg-white/95 hover:bg-white backdrop-blur-md px-5 py-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-900 shadow-xl border border-slate-200/80 transition-all hover:scale-105"
          >
            <Camera className="h-4 w-4 text-amber-700" />
            Show all {totalCount} photos
          </button>
        )}
      </div>

      {/* Full-Screen Lightbox Modal */}
      {lightboxOpen && currentImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${suiteName} photo gallery`}
          className="fixed inset-0 z-50 flex flex-col bg-slate-950/95 backdrop-blur-md text-white"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-white/10">
            <div className="flex items-center gap-3 min-w-0">
              <span className="text-xs font-black uppercase tracking-widest text-amber-400">
                {safeIndex + 1} / {filteredImages.length}
              </span>
              <span className="hidden sm:inline text-white/30">·</span>
              <span className="truncate text-sm font-semibold text-white/90">
                {suiteName}
              </span>
              <span className="hidden md:inline-flex rounded-full bg-white/10 px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80">
                {ROOM_IMAGE_CATEGORY_LABELS[currentImage.category]}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="Close photo gallery"
              className="inline-flex items-center gap-2 rounded-full bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white transition-colors"
            >
              <X className="h-4 w-4" />
              <span className="hidden sm:inline">Close</span>
            </button>
          </div>

          {/* Category Filter Pills */}
          {presentCategories.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto px-5 sm:px-8 py-3 border-b border-white/10">
              <button
                type="button"
                onClick={() => handleCategoryChange("all")}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                  activeCategory === "all"
                    ? "bg-amber-500 text-slate-950"
                    : "bg-white/10 text-white/80 hover:bg-white/20"
                }`}
              >
                All ({galleryImages.length})
              </button>
              {presentCategories.map(([cat, count]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleCategoryChange(cat)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                    activeCategory === cat
                      ? "bg-amber-500 text-slate-950"
                      : "bg-white/10 text-white/80 hover:bg-white/20"
                  }`}
                >
                  {ROOM_IMAGE_CATEGORY_LABELS[cat]} ({count})
                </button>
              ))}
            </div>
          )}

          {/* Main Image Stage */}
          <div className="relative flex-1 flex items-center justify-center px-4 sm:px-16 py-6 min-h-0">
            {filteredImages.length > 1 && (
              <button
                type="button"
                onClick={goPrev}
                aria-label="Previous photo"
                className="absolute left-3 sm:left-6 z-10 rounded-full bg-white/10 hover:bg-white/25 p-3 text-white transition-colors"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
            )}

            <div className="relative w-full h-full max-w-5xl max-h-[68vh]">
              <Image
                src={currentImage.url}
                alt={currentImage.alt_text || suiteName}
                fill
                className="object-contain"
                sizes="95vw"
                priority
              />
            </div>

            {filteredImages.length > 1 && (
              <button
                type="button"
                onClick={goNext}
                aria-label="Next photo"
                className="absolute right-3 sm:right-6 z-10 rounded-full bg-white/10 hover:bg-white/25 p-3 text-white transition-colors"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            )}
          </div>

          {/* Caption & Filmstrip */}
          <div className="px-5 sm:px-8 pb-5 pt-2 border-t border-white/10 space-y-3">
            {(currentImage.caption || currentImage.alt_text) && (
              <p className="text-center text-sm text-white/85 max-w-3xl mx-auto">
                {currentImage.caption || currentImage.alt_text}
              </p>
            )}

            {filteredImages.length > 1 && (
              <div className="flex items-center justify-center gap-2 overflow-x-auto py-1">
                {filteredImages.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`View photo ${idx + 1}`}
                    className={`relative h-14 w-20 shrink-0 rounded-lg overflow-hidden border-2 transition-all ${
                      idx === safeIndex
                        ? "border-amber-400 opacity-100 scale-105"
                        : "border-transparent opacity-55 hover:opacity-90"
                    }`}
                  >
                    <Image
                      src={img.url}
                      alt={img.alt_text || `${suiteName} thumbnail ${idx + 1}`}
                      fill
                      className="object-cover"
                      sizes="80px"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
