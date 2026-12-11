"use client";

import { Ban, Link2 } from "lucide-react";
import { computeTimelineSpan } from "@/lib/services/calendarUtils";
import type { RoomBlockRecord } from "@/lib/types/pms";
import {
  BLOCK_STYLES,
  STATUS_STYLES,
  formatDayHeader,
  type CalendarBookingItem,
  type CalendarRoomItem,
} from "./calendarTypes";

export default function TapeChart({
  dates,
  windowStart,
  windowDays,
  colMinWidth,
  todayIso,
  visibleRooms,
  visibleBookings,
  blocks,
  openQuickBookingForCell,
  openQuickBlockForCell,
  openBookingDrawer,
  setSelectedBlock,
}: {
  dates: string[];
  windowStart: string;
  windowDays: 14 | 30;
  colMinWidth: number;
  todayIso: string;
  visibleRooms: CalendarRoomItem[];
  visibleBookings: CalendarBookingItem[];
  blocks: RoomBlockRecord[];
  openQuickBookingForCell: (roomId: string, isoDate: string) => void;
  openQuickBlockForCell: (roomId: string, isoDate: string) => void;
  openBookingDrawer: (booking: CalendarBookingItem) => void;
  setSelectedBlock: (block: RoomBlockRecord | null) => void;
}) {
  return (
    <>
      {/* Tape Chart */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <div
            style={{
              minWidth: `${240 + windowDays * colMinWidth}px`,
            }}
          >
            {/* Calendar Header Row */}
            <div
              className="grid border-b border-slate-200 bg-slate-50/90"
              style={{
                gridTemplateColumns: `240px repeat(${windowDays}, minmax(${colMinWidth}px, 1fr))`,
              }}
            >
              <div className="sticky left-0 z-20 bg-slate-50 border-r border-slate-200 px-4 py-3 flex items-center">
                <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                  Suite ({visibleRooms.length})
                </span>
              </div>
              {dates.map((iso) => {
                const info = formatDayHeader(iso);
                const isToday = iso === todayIso;
                return (
                  <div
                    key={iso}
                    className={`px-1 py-2.5 text-center border-r border-slate-100 last:border-r-0 ${
                      isToday
                        ? "bg-amber-50 border-b-2 border-b-amber-500"
                        : info.isWeekend
                          ? "bg-slate-100/70"
                          : ""
                    }`}
                  >
                    <p className="text-[9px] font-bold uppercase text-slate-400">
                      {info.weekday}
                    </p>
                    <p
                      className={`text-xs font-black mt-0.5 ${
                        isToday ? "text-amber-700" : "text-slate-800"
                      }`}
                    >
                      {info.day}
                    </p>
                    <p className="text-[9px] text-slate-400">{info.month}</p>
                  </div>
                );
              })}
            </div>

            {/* Suite Rows */}
            {visibleRooms.length === 0 ? (
              <div className="py-16 text-center text-sm text-slate-400">
                No suites match this filter.
              </div>
            ) : (
              visibleRooms.map((room) => {
                const roomBookings = visibleBookings.filter(
                  (b) => b.room_id === room.id
                );
                const roomBlocks = blocks.filter(
                  (bl) => bl.room_id === room.id
                );

                return (
                  <div
                    key={room.id}
                    className="grid border-b border-slate-100 last:border-b-0 min-h-[78px] relative"
                    style={{
                      gridTemplateColumns: `240px repeat(${windowDays}, minmax(${colMinWidth}px, 1fr))`,
                    }}
                  >
                    {/* Sticky Suite Column */}
                    <div className="sticky left-0 z-20 bg-white border-r border-slate-200 px-4 py-3 flex flex-col justify-center">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {room.name}
                      </p>
                      <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                        <span className="font-semibold">{room.category}</span>
                        <span>·</span>
                        <span className="font-bold text-slate-700">
                          CA${room.price_per_night}
                        </span>
                      </div>
                      {room.connected_room_names.length > 0 && (
                        <span
                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 truncate"
                          title={`Adjoining: ${room.connected_room_names.join(", ")}`}
                        >
                          <Link2 className="h-3 w-3 shrink-0" />
                          Adjoining: {room.connected_room_names.join(", ")}
                        </span>
                      )}
                    </div>

                    {/* Interactive Day Cells Grid + Overlay Track */}
                    <div
                      className="col-span-full col-start-2 grid relative"
                      style={{
                        gridTemplateColumns: `repeat(${windowDays}, minmax(${colMinWidth}px, 1fr))`,
                      }}
                    >
                      {/* Background Clickable Day Cells */}
                      {dates.map((iso) => {
                        const info = formatDayHeader(iso);
                        const isToday = iso === todayIso;
                        return (
                          <button
                            key={iso}
                            type="button"
                            onClick={(e) =>
                              e.altKey
                                ? openQuickBlockForCell(room.id, iso)
                                : openQuickBookingForCell(room.id, iso)
                            }
                            title={`Click to book ${room.name} starting ${iso} (Alt+Click to block)`}
                            className={`h-full min-h-[78px] border-r border-slate-100 last:border-r-0 transition-colors hover:bg-amber-50/50 ${
                              isToday
                                ? "bg-amber-50/30"
                                : info.isWeekend
                                  ? "bg-slate-50/60"
                                  : "bg-white"
                            }`}
                          />
                        );
                      })}

                      {/* Blackout Block Bars */}
                      {roomBlocks.map((block) => {
                        const span = computeTimelineSpan({
                          itemStart: block.start_date,
                          itemEnd: block.end_date,
                          windowStart,
                          windowDays,
                        });
                        if (!span) return null;
                        const style =
                          BLOCK_STYLES[block.block_type] ??
                          BLOCK_STYLES.maintenance;
                        const leftPct = (span.startCol / windowDays) * 100;
                        const widthPct = (span.colSpan / windowDays) * 100;

                        return (
                          <button
                            key={block.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedBlock(block);
                            }}
                            style={{
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                            }}
                            className={`absolute top-2 bottom-2 z-10 rounded-xl border px-2.5 flex flex-col justify-center text-left transition-all shadow-xs overflow-hidden ${style.bar}`}
                            title={`${style.label}: ${block.start_date} → ${block.end_date}${block.reason ? ` (${block.reason})` : ""}`}
                          >
                            <span className="text-[11px] font-black truncate flex items-center gap-1">
                              <Ban className="h-3 w-3 shrink-0" />
                              {style.label}
                            </span>
                            {block.reason && (
                              <span className="text-[10px] opacity-80 truncate">
                                {block.reason}
                              </span>
                            )}
                          </button>
                        );
                      })}

                      {/* Reservation Bars */}
                      {roomBookings.map((booking) => {
                        const span = computeTimelineSpan({
                          itemStart: booking.check_in,
                          itemEnd: booking.check_out,
                          windowStart,
                          windowDays,
                        });
                        if (!span) return null;
                        const style =
                          STATUS_STYLES[booking.status] ??
                          STATUS_STYLES.confirmed;
                        const leftPct = (span.startCol / windowDays) * 100;
                        const widthPct = (span.colSpan / windowDays) * 100;

                        return (
                          <button
                            key={booking.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openBookingDrawer(booking);
                            }}
                            style={{
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                            }}
                            className={`absolute top-2 bottom-2 z-10 border px-2.5 flex flex-col justify-center text-left transition-all shadow-sm overflow-hidden ${
                              span.clippedLeft
                                ? "rounded-l-none"
                                : "rounded-l-xl"
                            } ${
                              span.clippedRight
                                ? "rounded-r-none"
                                : "rounded-r-xl"
                            } ${style.bar}`}
                            title={`${booking.guest_name} (${booking.source_name}) · ${booking.check_in} → ${booking.check_out}`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className="h-2 w-2 rounded-full shrink-0 ring-1 ring-white/70"
                                style={{ backgroundColor: booking.source_color }}
                              />
                              <span className="text-xs font-black truncate">
                                {span.clippedLeft ? "← " : ""}
                                {booking.guest_name}
                                {span.clippedRight ? " →" : ""}
                              </span>
                            </div>
                            <span className="text-[10px] opacity-90 truncate">
                              {booking.source_name} · {style.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </>
  );
}
