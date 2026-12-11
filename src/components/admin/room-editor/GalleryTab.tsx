"use client";

import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Loader2,
  Save,
  Star,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ROOM_IMAGE_CATEGORIES,
  ROOM_IMAGE_CATEGORY_LABELS,
  type RoomImageCategory,
} from "@/lib/types/rooms";
import type { useRoomGallery } from "./useRoomGallery";

export default function GalleryTab({
  gallery,
  name,
}: {
  gallery: ReturnType<typeof useRoomGallery>;
  name: string;
}) {
  const {
    images,
    setImages,
    uploadCategory,
    setUploadCategory,
    uploading,
    busyImageId,
    handleUploadFiles,
    handleSaveImageMeta,
    handleSetCover,
    handleMoveImage,
    handleDeleteImage,
  } = gallery;
  return (
    <div className="space-y-6">
      {/* Upload Box */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              Upload Suite Gallery Photos
            </h2>
            <p className="text-xs text-slate-500">
              Select up to 10 photos at once (JPG, PNG, WebP, or AVIF, max 5
              MB each). Choose a category tag for the batch before
              uploading.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500">
              Batch Category:
            </span>
            <select
              value={uploadCategory}
              onChange={(e) =>
                setUploadCategory(e.target.value as RoomImageCategory)
              }
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
            >
              {ROOM_IMAGE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {ROOM_IMAGE_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 hover:border-amber-500 hover:bg-amber-50/30 cursor-pointer transition-all text-center">
          {uploading ? (
            <>
              <Loader2 className="h-8 w-8 animate-spin text-amber-600" />
              <span className="text-sm font-bold text-slate-700">
                Uploading photos to gallery...
              </span>
            </>
          ) : (
            <>
              <UploadCloud className="h-8 w-8 text-amber-600" />
              <span className="text-sm font-bold text-slate-800">
                Click to choose multiple suite photos
              </span>
              <span className="text-xs text-slate-400">
                Bedroom, bathroom, living area, views, balcony, or floorplan
              </span>
            </>
          )}
          <input
            type="file"
            multiple
            disabled={uploading}
            accept="image/jpeg,image/png,image/webp,image/avif"
            onChange={(e) => {
              void handleUploadFiles(e.target.files);
              e.target.value = "";
            }}
            className="hidden"
          />
        </label>
      </section>

      {/* Gallery Cards */}
      {images.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-14 text-center text-sm text-slate-400">
          No gallery photos yet. Upload photos above to build the suite
          lightbox gallery.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {images.map((img, idx) => {
            const isBusy = busyImageId === img.id;
            return (
              <div
                key={img.id}
                className={`bg-white rounded-3xl border overflow-hidden shadow-sm flex flex-col ${
                  img.is_cover
                    ? "border-amber-400 ring-2 ring-amber-200"
                    : "border-slate-200"
                }`}
              >
                <div className="relative aspect-[16/10] bg-slate-100">
                  <Image
                    src={img.url}
                    alt={img.alt_text || name}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    className="object-cover"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    {img.is_cover && (
                      <span className="inline-flex items-center gap-1 bg-amber-500 text-slate-950 text-[10px] font-black uppercase px-2.5 py-1 rounded-full shadow">
                        <Star className="h-3 w-3 fill-current" />
                        Cover Photo
                      </span>
                    )}
                    <span className="bg-slate-950/75 text-white text-[10px] font-bold uppercase px-2.5 py-1 rounded-full backdrop-blur-xs">
                      #{idx + 1} · {ROOM_IMAGE_CATEGORY_LABELS[img.category]}
                    </span>
                  </div>
                </div>

                <div className="p-4 space-y-3 flex-1 flex flex-col">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        Category
                      </label>
                      <select
                        value={img.category}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((item) =>
                              item.id === img.id
                                ? {
                                    ...item,
                                    category: e.target
                                      .value as RoomImageCategory,
                                  }
                                : item
                            )
                          )
                        }
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold"
                      >
                        {ROOM_IMAGE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {ROOM_IMAGE_CATEGORY_LABELS[cat]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-black uppercase text-slate-400">
                        Alt Text (SEO)
                      </label>
                      <input
                        type="text"
                        value={img.alt_text}
                        onChange={(e) =>
                          setImages((prev) =>
                            prev.map((item) =>
                              item.id === img.id
                                ? { ...item, alt_text: e.target.value }
                                : item
                            )
                          )
                        }
                        placeholder="Suite bedroom with king bed"
                        className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[10px] font-black uppercase text-slate-400">
                      Lightbox Caption
                    </label>
                    <input
                      type="text"
                      value={img.caption}
                      onChange={(e) =>
                        setImages((prev) =>
                          prev.map((item) =>
                            item.id === img.id
                              ? { ...item, caption: e.target.value }
                              : item
                          )
                        )
                      }
                      placeholder="Optional caption displayed in the full-screen lightbox"
                      className="w-full px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-auto border-t border-slate-100">
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={idx === 0 || isBusy}
                        onClick={() => handleMoveImage(idx, -1)}
                        className="rounded-xl px-2.5"
                        title="Move earlier"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={idx === images.length - 1 || isBusy}
                        onClick={() => handleMoveImage(idx, 1)}
                        className="rounded-xl px-2.5"
                        title="Move later"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                      {!img.is_cover && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={isBusy}
                          onClick={() => handleSetCover(img)}
                          className="rounded-xl text-xs font-bold border-amber-200 text-amber-800 hover:bg-amber-50"
                        >
                          <Star className="h-3.5 w-3.5 mr-1" />
                          Set Cover
                        </Button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleSaveImageMeta(img)}
                        className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white text-xs font-bold"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            <Save className="h-3.5 w-3.5 mr-1" />
                            Save
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isBusy}
                        onClick={() => handleDeleteImage(img)}
                        className="rounded-xl border-red-200 text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
