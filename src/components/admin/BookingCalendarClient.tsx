"use client";

import { useMemo, useState } from "react";
import { addIsoDays, buildDateRange } from "@/lib/services/calendarUtils";
import type { PublicHotelSettings } from "@/lib/types/payments";
import type { BookingSourceRecord, RoomBlockRecord } from "@/lib/types/pms";
import type {
  CalendarBookingItem,
  CalendarRoomItem,
} from "./booking-calendar/calendarTypes";
import { useBookingDrawer } from "./booking-calendar/useBookingDrawer";
import { useRoomBlocks } from "./booking-calendar/useRoomBlocks";
import { useManualBooking } from "./booking-calendar/useManualBooking";
import CalendarHeader from "./booking-calendar/CalendarHeader";
import TapeChart from "./booking-calendar/TapeChart";
import BookingDrawer from "./booking-calendar/BookingDrawer";
import BlockInspectorModal from "./booking-calendar/BlockInspectorModal";
import CreateBlockModal from "./booking-calendar/CreateBlockModal";
import ManualBookingModal from "./booking-calendar/ManualBookingModal";

export type {
  CalendarBookingItem,
  CalendarRoomItem,
} from "./booking-calendar/calendarTypes";

export default function BookingCalendarClient({
  initialRooms,
  initialBookings,
  initialBlocks,
  sources,
  settings,
  todayIso,
}: {
  initialRooms: CalendarRoomItem[];
  initialBookings: CalendarBookingItem[];
  initialBlocks: RoomBlockRecord[];
  sources: BookingSourceRecord[];
  settings: PublicHotelSettings;
  todayIso: string;
}) {
  const [bookings, setBookings] =
    useState<CalendarBookingItem[]>(initialBookings);
  const [windowStart, setWindowStart] = useState(addIsoDays(todayIso, -2));
  const [windowDays, setWindowDays] = useState<14 | 30>(14);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showInactive, setShowInactive] = useState(false);

  const drawer = useBookingDrawer({ setBookings });
  const blocks = useRoomBlocks({ initialBlocks, initialRooms, todayIso });
  const manual = useManualBooking({
    initialRooms,
    sources,
    settings,
    todayIso,
    setBookings,
  });

  const dates = useMemo(
    () => buildDateRange(windowStart, windowDays),
    [windowStart, windowDays]
  );

  const categories = useMemo(() => {
    return Array.from(new Set(initialRooms.map((r) => r.category)));
  }, [initialRooms]);

  const visibleRooms = useMemo(() => {
    if (categoryFilter === "all") return initialRooms;
    return initialRooms.filter((r) => r.category === categoryFilter);
  }, [initialRooms, categoryFilter]);

  const visibleBookings = useMemo(() => {
    if (showInactive) return bookings;
    return bookings.filter(
      (b) => b.status !== "cancelled" && b.status !== "no_show"
    );
  }, [bookings, showInactive]);

  const colMinWidth = windowDays === 14 ? 66 : 42;

  return (
    <div className="max-w-[1400px] mx-auto space-y-6 pb-20">
      <CalendarHeader
        initialRooms={initialRooms}
        todayIso={todayIso}
        dates={dates}
        categories={categories}
        windowDays={windowDays}
        setWindowDays={setWindowDays}
        setWindowStart={setWindowStart}
        categoryFilter={categoryFilter}
        setCategoryFilter={setCategoryFilter}
        showInactive={showInactive}
        setShowInactive={setShowInactive}
        blocks={blocks}
        manual={manual}
      />

      <TapeChart
        dates={dates}
        windowStart={windowStart}
        windowDays={windowDays}
        colMinWidth={colMinWidth}
        todayIso={todayIso}
        visibleRooms={visibleRooms}
        visibleBookings={visibleBookings}
        blocks={blocks.blocks}
        openQuickBookingForCell={manual.openQuickBookingForCell}
        openQuickBlockForCell={blocks.openQuickBlockForCell}
        openBookingDrawer={drawer.openBookingDrawer}
        setSelectedBlock={blocks.setSelectedBlock}
      />

      <BookingDrawer drawer={drawer} />

      <BlockInspectorModal initialRooms={initialRooms} blocks={blocks} />

      <CreateBlockModal initialRooms={initialRooms} blocks={blocks} />

      <ManualBookingModal
        initialRooms={initialRooms}
        sources={sources}
        manual={manual}
      />
    </div>
  );
}
