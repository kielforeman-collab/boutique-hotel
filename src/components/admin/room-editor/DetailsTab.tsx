"use client";

import { Plus, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  formatBedSummary,
  slugifyRoomName,
  sqftToSqm,
} from "@/lib/services/roomUtils";
import {
  BED_TYPE_LABELS,
  BED_TYPES,
  ROOM_STATUS_LABELS,
  ROOM_STATUSES,
  VIEW_TYPE_OPTIONS,
  type BedType,
  type RoomStatus,
} from "@/lib/types/rooms";
import type { useSuiteDetails } from "./useSuiteDetails";

export default function DetailsTab({
  details,
}: {
  details: ReturnType<typeof useSuiteDetails>;
}) {
  const {
    name,
    setName,
    status,
    setStatus,
    slug,
    setSlug,
    pricePerNight,
    setPricePerNight,
    category,
    setCategory,
    roomNumber,
    setRoomNumber,
    sortOrder,
    setSortOrder,
    isFeatured,
    setIsFeatured,
    sizeSqft,
    setSizeSqft,
    bathrooms,
    setBathrooms,
    floorLabel,
    setFloorLabel,
    viewType,
    setViewType,
    maxAdults,
    setMaxAdults,
    maxChildren,
    setMaxChildren,
    bedConfig,
    setBedConfig,
    shortDescription,
    setShortDescription,
    description,
    setDescription,
  } = details;
  return (
    <div className="space-y-6">
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-6">
        <h2 className="text-lg font-black text-slate-900">
          Identity, Pricing &amp; Publishing
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Suite Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Publishing Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as RoomStatus)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            >
              {ROOM_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {ROOM_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center justify-between">
              <span>URL Slug (`/rooms/{slug}`)</span>
              <button
                type="button"
                onClick={() => setSlug(slugifyRoomName(name))}
                className="text-[11px] font-bold text-amber-700 hover:underline"
              >
                Auto-generate from name
              </button>
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Nightly Rate (CAD) *
            </label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={pricePerNight}
              onChange={(e) => setPricePerNight(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-black outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
            >
              <option value="Standard">Standard</option>
              <option value="Suite">Suite</option>
              <option value="Luxury">Luxury</option>
              {!["Standard", "Suite", "Luxury"].includes(category) && (
                <option value={category}>{category}</option>
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Room Number / Unit Code
            </label>
            <input
              type="text"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g., 804 or PH-01"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Catalog Sort Order
            </label>
            <input
              type="number"
              min={0}
              value={sortOrder}
              onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-semibold"
            />
          </div>
        </div>

        <div className="flex items-center justify-between p-4 rounded-2xl bg-amber-50/70 border border-amber-100">
          <label
            htmlFor="editor-featured"
            className="flex items-center gap-2 text-xs font-bold text-amber-900 cursor-pointer"
          >
            <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
            Feature this suite on the homepage hero showcase
          </label>
          <input
            id="editor-featured"
            type="checkbox"
            checked={isFeatured}
            onChange={(e) => setIsFeatured(e.target.checked)}
            className="h-5 w-5 accent-amber-600 cursor-pointer"
          />
        </div>
      </section>

      {/* Physical Specifications & Bed Configuration */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-6">
        <h2 className="text-lg font-black text-slate-900">
          Physical Specifications &amp; Bed Configuration
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Suite Size (sq ft) —{" "}
              <span className="text-amber-700">
                {sqftToSqm(sizeSqft)} m²
              </span>
            </label>
            <input
              type="number"
              min={100}
              max={20000}
              value={sizeSqft}
              onChange={(e) =>
                setSizeSqft(Math.max(100, Number(e.target.value) || 100))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Bathrooms
            </label>
            <input
              type="number"
              min={0.5}
              max={10}
              step={0.5}
              value={bathrooms}
              onChange={(e) =>
                setBathrooms(Math.max(0.5, Number(e.target.value) || 1))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Floor / Wing
            </label>
            <input
              type="text"
              value={floorLabel}
              onChange={(e) => setFloorLabel(e.target.value)}
              placeholder="e.g., Floor 8 or Penthouse"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Suite View
            </label>
            <input
              list="view-type-presets"
              value={viewType}
              onChange={(e) => setViewType(e.target.value)}
              placeholder="Harbour View"
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm"
            />
            <datalist id="view-type-presets">
              {VIEW_TYPE_OPTIONS.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Max Adults
            </label>
            <input
              type="number"
              min={1}
              max={16}
              value={maxAdults}
              onChange={(e) =>
                setMaxAdults(Math.max(1, Number(e.target.value) || 1))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Max Children
            </label>
            <input
              type="number"
              min={0}
              max={12}
              value={maxChildren}
              onChange={(e) =>
                setMaxChildren(Math.max(0, Number(e.target.value) || 0))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>
        </div>

        {/* Dynamic Bed Configuration */}
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-wider text-slate-700">
                Bed Configuration
              </p>
              <p className="text-xs text-slate-500">
                Preview: <strong>{formatBedSummary(bedConfig)}</strong>
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                setBedConfig((prev) => [
                  ...prev,
                  { type: "sofa_bed", count: 1 },
                ])
              }
              className="rounded-xl text-xs font-bold"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Bed
            </Button>
          </div>

          <div className="space-y-2">
            {bedConfig.map((bed, idx) => (
              <div
                key={`${bed.type}-${idx}`}
                className="flex flex-wrap items-center gap-3 p-3 rounded-2xl bg-slate-50 border border-slate-200"
              >
                <select
                  value={bed.type}
                  onChange={(e) =>
                    setBedConfig((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, type: e.target.value as BedType }
                          : item
                      )
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold"
                >
                  {BED_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {BED_TYPE_LABELS[bt]}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={bed.count}
                  onChange={(e) =>
                    setBedConfig((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? {
                              ...item,
                              count: Math.max(
                                1,
                                Math.min(6, Number(e.target.value) || 1)
                              ),
                            }
                          : item
                      )
                    )
                  }
                  className="w-20 px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-center"
                />
                {bedConfig.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setBedConfig((prev) =>
                        prev.filter((_, i) => i !== idx)
                      )
                    }
                    className="ml-auto p-2 rounded-xl text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Editorial Copy */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-5">
        <h2 className="text-lg font-black text-slate-900">
          Editorial Descriptions
        </h2>
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Short Summary (shown on suite cards &amp; SEO meta)
          </label>
          <input
            type="text"
            maxLength={280}
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Sunlit corner suite overlooking Coal Harbour with freestanding soaking tub."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Full Editorial Description *
          </label>
          <textarea
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </section>
    </div>
  );
}
