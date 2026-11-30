"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Search, Sparkles, Tag, Utensils, X } from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import type { MenuItem, PromoCode, Restaurant } from "@/lib/types";

interface MatchingDish extends MenuItem {
  restaurantName: string;
  restaurantSlug: string;
}

export function CommandSearchModal() {
  const router = useRouter();
  const { isCommandOpen, setIsCommandOpen, showToast } = useApp();
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [dishes, setDishes] = useState<MatchingDish[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isCommandOpen) return;
    let active = true;
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/restaurants?q=${encodeURIComponent(query)}`, { cache: "no-store" });
        if (res.ok && active) {
          const data = await res.json();
          setRestaurants((data.restaurants || []).slice(0, 4));
          setDishes((data.matchingDishes || []).slice(0, 5));
          setPromos((data.promos || []).slice(0, 3));
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 160);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query, isCommandOpen]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCommandOpen(false);
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, [setIsCommandOpen]);

  return (
    <AnimatePresence>
      {isCommandOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsCommandOpen(false)}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/60 p-4 pt-16 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, y: -16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ type: "spring", stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <Search className="h-5 w-5 text-[#FF5A36]" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search dishes, restaurants, cuisines, or coupons..."
                className="flex-1 bg-transparent text-sm font-semibold text-slate-900 outline-none placeholder:text-slate-400 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setIsCommandOpen(false)}
                className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="max-h-[65vh] overflow-y-auto p-5 space-y-5">
              {loading ? (
                <p className="text-xs font-semibold text-slate-400">Searching SwiftBite kitchens...</p>
              ) : null}

              {dishes.length > 0 ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Utensils className="h-3.5 w-3.5" />
                    Dishes
                  </p>
                  <div className="space-y-1.5">
                    {dishes.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => {
                          setIsCommandOpen(false);
                          router.push(`/restaurants/${d.restaurantSlug}`);
                        }}
                        className="flex w-full items-center justify-between rounded-2xl border border-slate-100 p-3 text-left transition hover:border-[#FF5A36]/50 hover:bg-[#FFF1ED]/40 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={d.imageUrl} alt={d.name} className="h-10 w-10 rounded-xl object-cover" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <DietaryBadge tag={d.dietaryTag} />
                              <span className="truncate text-sm font-bold text-slate-900 dark:text-white">
                                {d.name}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">{d.restaurantName}</p>
                          </div>
                        </div>
                        <span className="font-mono text-xs font-extrabold text-[#FF5A36]">
                          {formatINR(d.pricePaise)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {restaurants.length > 0 ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Restaurants
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {restaurants.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setIsCommandOpen(false);
                          router.push(`/restaurants/${r.slug}`);
                        }}
                        className="flex items-center justify-between rounded-2xl border border-slate-100 p-3 text-left transition hover:border-[#FF5A36]/50 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={r.coverImage} alt={r.name} className="h-10 w-10 rounded-xl object-cover" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                              {r.name}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {r.avgDeliveryMins}m • {r.rating.toFixed(1)}★
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-slate-400" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {promos.length > 0 ? (
                <div className="space-y-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <Tag className="h-3.5 w-3.5" />
                    Active Coupons
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {promos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(p.code);
                          showToast(`Copied ${p.code}!`, "success");
                        }}
                        className="rounded-xl border border-dashed border-[#FF5A36]/50 bg-[#FFF1ED]/60 px-3 py-1.5 text-xs font-bold text-[#FF5A36] dark:bg-[#2a1714]"
                      >
                        {p.code} — {p.title}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
