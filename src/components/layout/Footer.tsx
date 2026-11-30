"use client";

import React from "react";
import Link from "next/link";
import { Bike, Flame, ShieldCheck, Smartphone, Sparkles } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-slate-950 text-slate-300 dark:border-slate-800 dark:bg-[#06090f]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-10 flex flex-col items-start justify-between gap-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <p className="text-lg font-black text-white">For better experience, order live on SwiftBite</p>
            <p className="mt-1 text-xs text-slate-400">
              Pin-checked doorstep delivery with OpenFreeMap, Office Lunch group carts, Self Pickup & live rider GPS.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-bold text-white">
              <Smartphone className="h-4 w-4 text-[#FF5A36]" />
              English + ಕನ್ನಡ
            </span>
            <span className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-bold text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
              Supabase Secured
            </span>
          </div>
        </div>

        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A36] to-[#FF7E5F] text-white">
                <Flame className="h-5 w-5" />
              </span>
              <span className="text-xl font-black tracking-tight text-white">
                Swift<span className="text-[#FF5A36]">Bite</span>
              </span>
            </Link>
            <p className="text-xs leading-relaxed text-slate-400">
              Transparent Bengaluru food delivery & self-pickup built on OpenFreeMap vector maps, road ETAs, and collaborative team ordering.
            </p>
            <p className="text-[11px] font-semibold text-slate-500">© {new Date().getFullYear()} SwiftBite Technologies</p>
          </div>

          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">Explore</h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/" className="transition hover:text-white">
                  Restaurants Near You
                </Link>
              </li>
              <li>
                <Link href="/orders" className="transition hover:text-white">
                  Orders & Smart Reorder
                </Link>
              </li>
              <li>
                <Link href="/profile" className="transition hover:text-white">
                  SwiftWallet & Notification Prefs
                </Link>
              </li>
              <li>
                <Link href="/checkout" className="transition hover:text-white">
                  Checkout, Pickup & Offers
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">For Partners & Riders</h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-400">
              <li>
                <Link href="/partner" className="inline-flex items-center gap-1.5 font-semibold text-[#FF5A36] hover:underline">
                  <Sparkles className="h-3.5 w-3.5" />
                  Partner with us
                </Link>
              </li>
              <li>
                <Link href="/rider" className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:underline">
                  <Bike className="h-3.5 w-3.5" />
                  Rider Dispatch Dashboard
                </Link>
              </li>
              <li>
                <Link href="/partner" className="transition hover:text-white">
                  Busy Mode & Menu Disclosures
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-extrabold uppercase tracking-wider text-white">Delivery Hubs</h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-400">
              <li>Indiranagar • Koramangala</li>
              <li>HSR Layout • Domlur EGL</li>
              <li>Jayanagar • MG Road</li>
              <li>Whitefield & Manyata (Pickup Ready)</li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
