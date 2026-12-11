"use client";

import { Link2, Loader2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { OtherSuiteSummary } from "./roomEditorTypes";
import type { useRoomConnections } from "./useRoomConnections";
import type { useSuiteDetails } from "./useSuiteDetails";

export default function PoliciesTab({
  details,
  connections,
  otherSuites,
}: {
  details: ReturnType<typeof useSuiteDetails>;
  connections: ReturnType<typeof useRoomConnections>;
  otherSuites: OtherSuiteSummary[];
}) {
  const {
    name,
    minNights,
    setMinNights,
    maxNights,
    setMaxNights,
    savingDetails,
    handleSaveAllDetails,
  } = details;
  const {
    connectedIds,
    setConnectedIds,
    connectionNote,
    setConnectionNote,
    savingConnections,
    handleSaveConnections,
  } = connections;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5 h-fit">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Length-of-Stay Restrictions
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enforced automatically in `/api/rooms/[id]/availability` and
            Square checkout.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Minimum Nights
            </label>
            <input
              type="number"
              min={1}
              max={30}
              value={minNights}
              onChange={(e) =>
                setMinNights(Math.max(1, Number(e.target.value) || 1))
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700">
              Maximum Nights
            </label>
            <input
              type="number"
              min={minNights}
              max={365}
              value={maxNights}
              onChange={(e) =>
                setMaxNights(
                  Math.max(minNights, Number(e.target.value) || minNights)
                )
              }
              className="w-full px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold"
            />
          </div>
        </div>

        <Button
          type="button"
          disabled={savingDetails}
          onClick={handleSaveAllDetails}
          className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold"
        >
          {savingDetails ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          Save Stay Rules
        </Button>
      </section>

      <section className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-lg font-black text-slate-900">
            Adjoining / Connecting Suites
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select suites physically connected to {name}. Links are updated
            symmetrically.
          </p>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {otherSuites.map((candidate) => {
            const checked = connectedIds.includes(candidate.id);
            return (
              <label
                key={candidate.id}
                className={`flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all ${
                  checked
                    ? "bg-amber-50 border-amber-300"
                    : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {candidate.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {candidate.category} · CA${candidate.price_per_night}
                    /night
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setConnectedIds((prev) =>
                      prev.includes(candidate.id)
                        ? prev.filter((id) => id !== candidate.id)
                        : [...prev, candidate.id]
                    )
                  }
                  className="h-5 w-5 accent-amber-600"
                />
              </label>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-700">
            Connection Note
          </label>
          <input
            type="text"
            value={connectionNote}
            onChange={(e) => setConnectionNote(e.target.value)}
            placeholder="Connecting interior door"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm"
          />
        </div>

        <Button
          type="button"
          disabled={savingConnections}
          onClick={handleSaveConnections}
          className="rounded-xl bg-slate-900 hover:bg-amber-600 text-white font-bold"
        >
          {savingConnections ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Link2 className="h-4 w-4 mr-2" />
          )}
          Save Adjoining Links
        </Button>
      </section>
    </div>
  );
}
