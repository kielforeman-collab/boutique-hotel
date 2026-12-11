"use client";

import { CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AMENITY_CATALOG, AMENITY_GROUPS } from "@/lib/types/rooms";
import type { useSuiteDetails } from "./useSuiteDetails";

export default function AmenitiesTab({
  details,
}: {
  details: ReturnType<typeof useSuiteDetails>;
}) {
  const {
    petFriendly,
    setPetFriendly,
    accessible,
    setAccessible,
    smokingAllowed,
    setSmokingAllowed,
    amenities,
    savingDetails,
    handleSaveAllDetails,
    toggleAmenity,
    highlights,
    setHighlights,
    newHighlight,
    setNewHighlight,
    handleAddHighlight,
  } = details;
  return (
    <div className="space-y-6">
      {/* Suite Accessibility & Policy Flags */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-4">
        <h2 className="text-lg font-black text-slate-900">
          Suite Badges &amp; Guest Policies
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            {
              label: "Pet-Friendly Suite",
              desc: "Welcomes dogs with bed & bowls",
              checked: petFriendly,
              onChange: setPetFriendly,
            },
            {
              label: "Wheelchair Accessible",
              desc: "Step-free entry & accessible bath",
              checked: accessible,
              onChange: setAccessible,
            },
            {
              label: "Smoking Permitted",
              desc: "Leave unchecked for 100% smoke-free",
              checked: smokingAllowed,
              onChange: setSmokingAllowed,
            },
          ].map((flag) => (
            <label
              key={flag.label}
              className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer"
            >
              <div>
                <p className="text-sm font-bold text-slate-900">
                  {flag.label}
                </p>
                <p className="text-xs text-slate-500">{flag.desc}</p>
              </div>
              <input
                type="checkbox"
                checked={flag.checked}
                onChange={(e) => flag.onChange(e.target.checked)}
                className="h-5 w-5 accent-amber-600"
              />
            </label>
          ))}
        </div>
      </section>

      {/* Categorized Amenity Checkboxes */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-black text-slate-900">
              Suite Amenities ({amenities.length} selected)
            </h2>
            <p className="text-xs text-slate-500">
              Selected amenities appear with icons on the guest suite page
              and sync to OTA/Google feeds.
            </p>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={handleSaveAllDetails}
            disabled={savingDetails}
            className="rounded-xl bg-slate-900 text-white font-bold"
          >
            <Save className="h-3.5 w-3.5 mr-1.5" />
            Save
          </Button>
        </div>

        <div className="space-y-6">
          {AMENITY_GROUPS.map((group) => {
            const groupItems = AMENITY_CATALOG.filter(
              (a) => a.group === group
            );
            return (
              <div key={group} className="space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-widest text-amber-700">
                  {group}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {groupItems.map((item) => {
                    const checked = amenities.includes(item.key);
                    return (
                      <label
                        key={item.key}
                        className={`flex items-center gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                          checked
                            ? "bg-amber-50 border-amber-300 text-slate-900"
                            : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAmenity(item.key)}
                          className="h-4 w-4 accent-amber-600 shrink-0"
                        />
                        <span className="text-xs font-bold">
                          {item.label}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Suite Highlights Bullets */}
      <section className="bg-white rounded-3xl border border-slate-200 p-6 md:p-8 shadow-sm space-y-4">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Signature Suite Highlights
          </h2>
          <p className="text-xs text-slate-500">
            Add 3–5 short stand-out selling points shown prominently on the
            suite page.
          </p>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newHighlight}
            onChange={(e) => setNewHighlight(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddHighlight();
              }
            }}
            placeholder="e.g., Private terrace overlooking Coal Harbour"
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
          />
          <Button
            type="button"
            onClick={handleAddHighlight}
            className="rounded-xl bg-slate-900 text-white font-bold"
          >
            <Plus className="h-4 w-4 mr-1" />
            Add
          </Button>
        </div>

        <div className="space-y-2">
          {highlights.map((hl, idx) => (
            <div
              key={`${hl}-${idx}`}
              className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            >
              <span className="flex items-center gap-2 font-medium text-slate-800">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                {hl}
              </span>
              <button
                type="button"
                onClick={() =>
                  setHighlights((prev) => prev.filter((_, i) => i !== idx))
                }
                className="text-red-500 hover:text-red-700 p-1"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
