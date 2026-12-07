/** @format */
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Home, AlertCircle, ArrowLeft } from "lucide-react";
import { getAllRooms } from "@/lib/services/roomService";
import type { SuiteRecord } from "@/lib/types/rooms";
import RoomCard from "@/components/rooms/RoomCard";

export default function AllRoomsPage() {
  const [rooms, setRooms] = useState<SuiteRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchRooms = async () => {
      try {
        setLoading(true);
        const data = await getAllRooms();
        setRooms(data || []);
      } catch (err) {
        setError("Unable to load our suite collection at this moment.");
        console.error("Room Fetching Error:", err);
      } finally {
        setLoading(false);
      }
    };
    fetchRooms();
  }, []);

  if (loading) return <LoadingSpinner />;
  if (error) return <ErrorState message={error} />;

  return (
    <div className="min-h-screen bg-surface text-on-surface pt-28 sm:pt-32 pb-20">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <PageHeader count={rooms.length} />

        {rooms.length === 0 ? (
          <EmptyRoomsState />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
            {rooms.map((room) => (
              <RoomCard
                key={room.id}
                room={{
                  ...room,
                  category: room.category || "Heritage Suite",
                }}
              />
            ))}
          </div>
        )}

        <BottomNavigation show={rooms.length > 0} />
      </div>
    </div>
  );
}

function PageHeader({ count }: { count: number }) {
  return (
    <header className="mb-12 pb-8 border-b border-outline-variant flex flex-col md:flex-row md:items-end justify-between gap-6">
      <div className="space-y-3 max-w-2xl">
        <span className="font-label text-label-md text-secondary uppercase block">
          East Pender · Suite Collection
        </span>
        <h1 className="font-headline text-display-lg-mobile md:text-display-lg text-on-surface text-balance">
          Suites &amp; Residences
        </h1>
        <p className="font-body text-body-lg text-on-surface-variant text-pretty">
          Each suite combines restored 1912 Douglas fir architecture, deep stone
          baths, and quiet views over Vancouver&rsquo;s historic Chinatown.
        </p>
      </div>

      <div className="flex flex-col md:items-end gap-1 shrink-0">
        <span className="font-headline text-headline-md text-primary tabular-nums">
          {count} {count === 1 ? "Suite" : "Suites"}
        </span>
        <span className="font-label text-label-sm text-on-surface-variant uppercase">
          Available to Browse
        </span>
      </div>
    </header>
  );
}

function LoadingSpinner() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface px-6 gap-4">
      <Loader2 className="h-9 w-9 animate-spin text-primary" />
      <p className="font-label text-label-md text-on-surface-variant uppercase">
        Loading Suite Collection
      </p>
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface text-center px-6 gap-4">
      <AlertCircle className="h-10 w-10 text-error" />
      <h2 className="font-headline text-headline-md text-on-surface">
        {message}
      </h2>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-full bg-primary hover:bg-primary-container text-on-primary px-6 py-2.5 font-body text-label-lg transition-colors"
      >
        Try Again
      </button>
    </div>
  );
}

function EmptyRoomsState() {
  return (
    <div className="text-center py-16 bg-surface-container-lowest rounded-md border border-outline-variant px-6 space-y-6">
      <h2 className="font-headline text-headline-md text-on-surface-variant">
        Our suite collection is currently being curated.
      </h2>
      <Link
        href="/"
        className="inline-flex items-center gap-2 rounded-full bg-primary hover:bg-primary-container text-on-primary px-6 py-2.5 font-body text-label-lg transition-colors"
      >
        <Home size={16} /> Return Home
      </Link>
    </div>
  );
}

function BottomNavigation({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <div className="mt-14 pt-8 border-t border-outline-variant flex items-center justify-between">
      <Link
        href="/"
        className="inline-flex items-center gap-2 font-label text-label-md uppercase text-on-surface-variant hover:text-primary transition-colors"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Pender &amp; Silk
      </Link>
      <Link
        href="/guide"
        className="font-label text-label-md uppercase text-secondary hover:text-primary transition-colors"
      >
        Explore Chinatown Guide →
      </Link>
    </div>
  );
}
