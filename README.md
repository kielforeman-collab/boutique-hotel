# 🏨 LuxeStay — Premium Hotel Guest Experience Platform

<div align="center">


<br />

[![Live Demo](https://img.shields.io/badge/DEMO-Live_Preview-amber?style=for-the-badge&logo=vercel)](https://luxestay-guest-platform.vercel.app)
[![Framework](https://img.shields.io/badge/Framework-Next.js_15-black?style=for-the-badge&logo=next.js)](https://nextjs.org)
[![Database](https://img.shields.io/badge/Database-Supabase-emerald?style=for-the-badge&logo=supabase)](https://supabase.com)
[![Auth](https://img.shields.io/badge/Auth-NextAuth_v5-purple?style=for-the-badge&logo=auth0)](https://authjs.dev)
[![Language](https://img.shields.io/badge/Language-TypeScript-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org)

<p align="center">
<strong>
A modern hotel platform designed to elevate the guest experience —
from room discovery to digital concierge services, all in one seamless system.
</strong>
<br />
Built with <b>Next.js 15 (App Router)</b>, <b>TypeScript</b>, and <b>Supabase</b>.
</p>

</div>

---

## 🚀 Live Demo

  <a href="https://luxestay-guest-platform.vercel.app/">
    <img src="https://img.shields.io/badge/Live_Demo-Visit-success?style=for-the-badge&logo=vercel" />
  </a>

---

## 🧠 Project Overview

**LuxeStay** is a full-stack hotel web application simulating a real-world hospitality workflow.

The platform enables guests to:
- 🏨 Explore luxury rooms & suites.
- 📅 Book stays seamlessly with **Pay at Arrival**.
- 👤 Access a personal guest dashboard.
- 🛎️ Use the **Digital Guide** to explore hotel amenities.

While allowing hotel administrators to:
- 🛠️ Manage inventory & pricing in real-time.
- 📊 Monitor bookings and guest stats.
- 🔒 Securely access controls via role-based authentication.

---

## 🖼️ Visual Tour

### 🏠 Landing Page
<p>Elegant hero section showcasing the hotel brand and available rooms.</p>
<img src="./public/screenshots/homepage-hero.png" alt="Homepage Hero" />

---

### 🛌 Featured Luxury Suites
<p>A curated showcase of our most exclusive suites, handpicked for guests seeking the ultimate luxury experience.</p>
<img src="./public/screenshots/featured-rooms.png" alt="Featured Rooms Section" />

---

### 🏨 Room Details
<p>Detailed view of room specifications, high-res imagery, and booking options.</p>
<img src="./public/screenshots/room-details.png" alt="Room Details" />

---

### 🧾 Checkout — Pay at Arrival
<p>A simplified checkout experience with no online payment required, ensuring trust and speed.</p>
<img src="./public/screenshots/checkout-page.png" alt="Checkout Page" />

---


### 📖 Interactive Hotel Guide
<p>A digital concierge experience where guests can explore dining options like the <b>Main Restaurant</b> and <b>Sky Bar</b>, or quickly reach the front desk for immediate assistance.</p>
<img src="./public/screenshots/hotel-guide.png" alt="Hotel Guide" />

---

### 🛠️ Advanced Inventory Management (Admin)
<p>A powerful control panel for hotel administrators to manage the property inventory. It allows real-time monitoring of suites, price adjustments (e.g., $700/night), and full CRUD operations for room listings.</p>
<img src="./public/screenshots/admin-inventory.png" alt="Admin Inventory" />

---


## 📂 Project Structure

Organized following the **Next.js App Router** architecture for scalability.

```bash
app/
├── (auth)/               # Authentication Routes (Login/Register)
├── admin/                # Protected Admin Dashboard & Inventory
├── checkout/[id]/        # Dynamic Booking Flow
├── guide/                # Hotel Digital Guide & Services
├── profile/              # Guest Dashboard (My Stays)
├── rooms/                # Room Browsing & Filtering
│   └── [id]/             # Single Room Details Page
├── layout.tsx            # Root Layout & Providers
└── page.tsx              # Landing Page
components/               # Reusable UI Components
lib/                      # Core Logic
├── services/             # API & Data Fetching Services
├── supabase.ts           # Supabase Client Configuration
└── utils.ts              # Helper Functions
```

---

## ⚡ One-Click Deploy & All-GUI Setup

### Option 1: Deploy to Vercel (1 Click)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fkielforeman-collab%2Fboutique-hotel&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY,SUPABASE_SERVICE_ROLE_KEY&envDescription=Only%20these%203%20Supabase%20keys%20are%20needed%20to%20boot%20LuxeStay.%20Square%20keys%2C%20webhooks%2C%20and%20Canadian%20taxes%20are%20configured%20in%20%2Fadmin%2Fsetup.&project-name=luxestay-hotel)

1. Click **Deploy with Vercel** and enter only your **3 Supabase keys** (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`).
2. Sign in as an admin and open **`/admin/setup`** — the interactive 4-step **GUI Setup Wizard** handles everything else automatically:
   - **Step 1:** 1-click Database Migration & Supabase Vault installer (or 1-click Copy SQL + direct Supabase SQL Editor link).
   - **Step 2:** Connect Square Sandbox/Production (token encrypted in Supabase Vault, active CAD Location auto-selected).
   - **Step 3:** 1-click Auto-Register Square Webhook & Live Test Ping (signature key automatically saved to Supabase Vault).
   - **Step 4:** 1-click Canadian Province Tax & Fee Preset (CAD inclusive line-item breakdown).

### Option 2: Run Locally (GUI Bootstrap)

```bash
npm install
npm run dev
```

Open **`http://localhost:3000/setup`** in your browser — enter your 3 Supabase keys in the GUI to write `.env.local` automatically, restart `npm run dev` once, then finish in **`/admin/setup`**.

---

## 🛠️ Tech Stack

- **Framework:** Next.js 16.5 (App Router + Turbopack + `proxy.ts`), React 19.3, TypeScript 6
- **Styling:** Tailwind CSS 4.3, Radix UI, Lucide Icons, Sonner Toasts
- **Database & Auth:** Supabase (PostgreSQL, SSR Auth, Row Level Security, Supabase Vault)
- **Payments:** Square Node.js SDK v46 (`SquareClient`), Square Web Payments SDK (Card, Apple Pay, Google Pay, 3DS/SCA), Square Checkout API (Payment Links), HMAC-SHA256 Webhooks, Automated 24h Deposit-Retention Refunds

---

## 🤝 Contributing
Contributions are welcome! Please feel free to submit a Pull Request.
