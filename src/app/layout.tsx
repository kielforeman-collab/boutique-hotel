/** @format */

import type { Metadata } from "next";
import {
  Wix_Madefor_Display,
  Instrument_Sans,
  Red_Hat_Mono,
} from "next/font/google";
import "./globals.css";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";
import AdminAwareFooter from "@/components/layout/AdminAwareFooter";
import { Toaster } from "@/components/ui/sonner";

const wixDisplay = Wix_Madefor_Display({
  variable: "--font-wix-display",
  subsets: ["latin"],
  weight: ["500", "600"],
  display: "swap",
});

const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const redHatMono = Red_Hat_Mono({
  variable: "--font-red-hat-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pender & Silk | Boutique Heritage Hotel — Vancouver",
  description:
    "A 28-suite architectural heritage sanctuary at 142 East Pender Street in Vancouver's historic Chinatown.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <body
        className={`${wixDisplay.variable} ${instrumentSans.variable} ${redHatMono.variable} font-body antialiased bg-surface text-on-surface flex flex-col min-h-screen`}
      >
        <Navbar />
        <main className="flex-grow">{children}</main>
        <AdminAwareFooter>
          <Footer />
        </AdminAwareFooter>
        <Toaster richColors position="top-right" />
      </body>
    </html>
  );
}