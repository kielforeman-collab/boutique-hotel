/** @format */
"use client";

import Link from "next/link";
import { Loader2 } from "lucide-react";

export function ChevronRight({ size }: { size: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

export function LoadingState() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-4">
      <Loader2 className="animate-spin text-amber-600 h-10 w-10" />
      <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">
        Loading Suite Checkout...
      </p>
    </div>
  );
}

export function ErrorState() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-white gap-6">
      <h2 className="text-2xl font-black uppercase tracking-tight">
        Suite Not Found
      </h2>
      <Link
        href="/rooms"
        className="bg-slate-950 text-white px-8 py-4 rounded-xl font-bold text-xs uppercase tracking-widest"
      >
        Return to Gallery
      </Link>
    </div>
  );
}
