# SwiftBite — Full-Stack Food Delivery & Office Lunch Platform

SwiftBite is a production-ready Next.js 16 (App Router) food delivery web application engineered with **Supabase Postgres & Auth**, **Razorpay Checkout**, **MapLibre GL + OpenFreeMap** interactive delivery zone verification, **Office Lunch Group Ordering**, **Partner Kitchen Portal**, **Rider Dispatch Console**, and **Admin Operations & Friction Telemetry**.

## Key Features

### Customer Discovery & Ordering
- **Free Interactive Maps (`MapLibre GL + OpenFreeMap`)**: Drop or drag your doorstep pin, confirm your apartment gate & landmark, and check server-side delivery zone eligibility before ordering (`Can this kitchen deliver to my door?`). Includes optional **Geoapify** / OpenStreetMap Nominatim + Bengaluru landmark directory & OSRM road distance estimates.
- **Shop by Budget (Fees Included)**: Filter for meals under ₹250 and dinners for two under ₹600 with delivery fees, platform fees, and 5% GST factored in.
- **Shareable Dish URLs (`/dishes/[id]`)**: Dedicated dish links with portion sizes, ingredients, allergen disclosures (explicitly noted when omitted by the kitchen), spice levels, and live modifiers.
- **Smart Reorder & Closed Kitchen Alternatives**: Reorder checks live price changes & sold-out dishes individually; closed kitchens display next reopening time (`nextOpenAt`) and comparable open kitchens delivering now.
- **English & Kannada (`EN | ಕನ್ನಡ`) Core Flow**: Language toggle covering discovery, doorstep map entry, budget pills, checkout, notifications, and live delivery status labels.
- **Self Pickup Mode**: Waives delivery fees & rider tips for pickup orders, displays the kitchen entrance OpenFreeMap marker & pickup instructions, and issues a short collection code (`PK-xxx`).

### Group Carts & Office Lunch Mode
- Real-time collaborative group rooms (`/group/[code]`) backed by Supabase Postgres & Realtime.
- Office Lunch mode with invite links, per-person budget caps, ordering countdown timer, member **I'm Ready** status, host **Lock / Unlock Cart**, reusable team templates, and **Order Together Again** with headcount adjustments.

### Partner, Rider & Admin Operations
- **Partner Kitchen Portal (`/partner`)**: Accept/reject/prepare/dispatch orders, toggle Busy Mode (`+15m` prep estimate), pause scheduled delivery slots without closing, manage Self Pickup notes, and edit dish portion/ingredient/allergen disclosures.
- **Rider Dispatch Dashboard (`/rider`)**: Pickup & dropoff OpenFreeMap route view, apartment gate instructions, live GPS ping broadcasts (`rider_updated_at`), delay reporting, gate arrival notifications, and 4-digit OTP handoff.
- **Admin Ops & Friction Telemetry (`/admin`)**: GMV & commission analytics, restaurant approvals, promo engine, Razorpay status, delay intervention queue (`Extend ETA`, `Goodwill Credit`, `Resolve`), and 3 core customer friction counters (`Zero-Result Searches`, `Checkout Failures`, `Late Deliveries`).
- **Dark & Light Theme**: Persistent theme switcher across all routes and map overlays.

## Local Setup

```bash
npm install
cp .env.local.example .env.local
# Populate Supabase URL, Publishable Key, and Razorpay keys in .env.local or razorpay-keys.json
npm test
npm run dev
```

## Deployment on Vercel

1. Set environment variables in Vercel Project Settings (`Production` & `Preview`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `NEXT_PUBLIC_RAZORPAY_KEY_ID`
   - `AUTH_SECRET`
   - `ADMIN_EMAILS`
   - `GEOAPIFY_API_KEY` (optional)
2. Add your production Vercel URL (`https://<your-domain>.vercel.app/auth/callback`) to **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.
