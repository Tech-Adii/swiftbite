"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  BadgePercent,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Heart,
  Leaf,
  MapPin,
  Navigation,
  Radio,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Store,
  Tag,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { SmartReorderModal } from "@/components/customer/SmartReorderModal";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR, getStatusMeta } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { GroupCart, MenuItem, Order, PromoCode, Restaurant } from "@/lib/types";

interface MatchingDish extends MenuItem {
  restaurantName: string;
  restaurantSlug: string;
  estimatedAllInPaise?: number;
}

const MIND_CUISINES = [
  { id: "all", label: "All Delicacies", image: "/images/hero-banner.jpg" },
  { id: "biryani", label: "Biryani & Kebabs", image: "/images/rest-spice-route.jpg" },
  { id: "burgers", label: "Smash Burgers", image: "/images/rest-bombay-burger.jpg" },
  { id: "pizza", label: "Woodfire Pizza", image: "/images/rest-napoli-pizza.jpg" },
  { id: "south indian", label: "South Indian", image: "/images/rest-sattvik-tiffin.jpg" },
  { id: "asian", label: "Asian & Ramen", image: "/images/rest-umami-wok.jpg" },
  { id: "healthy", label: "Protein Bowls", image: "/images/rest-greenbowl.jpg" },
  { id: "desserts", label: "Desserts", image: "/images/rest-banjara-dessert.jpg" },
  { id: "coastal", label: "Coastal Curry", image: "/images/rest-coastal-curry.jpg" },
];

export function HomeDiscovery({
  initialRestaurants,
  initialPromos,
}: {
  initialRestaurants: Restaurant[];
  initialPromos: PromoCode[];
}) {
  const router = useRouter();
  const {
    user,
    locale,
    confirmedPin,
    deliveryZones,
    setIsDoorMapOpen,
    selectedAddress,
    favoriteIds,
    toggleFavorite,
    setIsCommandOpen,
    showToast,
  } = useApp();

  const [restaurants, setRestaurants] = useState<Restaurant[]>(initialRestaurants);
  const [matchingDishes, setMatchingDishes] = useState<MatchingDish[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>(initialPromos);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [savedGroupCarts, setSavedGroupCarts] = useState<GroupCart[]>([]);
  const [loading, setLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [cuisine, setCuisine] = useState("all");
  const [vegOnly, setVegOnly] = useState(false);
  const [minRating, setMinRating] = useState(0);
  const [maxTime, setMaxTime] = useState(0);
  const [collection, setCollection] = useState("");
  const [budget, setBudget] = useState<"" | "under_250" | "under_600_two">("");
  const [sort, setSort] = useState("relevance");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [reorderModalOrderId, setReorderModalOrderId] = useState<string | null>(null);
  const [cloningGroupId, setCloningGroupId] = useState<string | null>(null);

  const mindScrollRef = useRef<HTMLDivElement | null>(null);
  const topChainsScrollRef = useRef<HTMLDivElement | null>(null);
  const lastLoggedZeroRef = useRef<string>("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery), 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    let active = true;
    const fetchFiltered = async () => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (cuisine !== "all") params.set("cuisine", cuisine);
        if (vegOnly) params.set("veg", "true");
        if (minRating > 0) params.set("minRating", String(minRating));
        if (maxTime > 0) params.set("maxTime", String(maxTime));
        if (collection) params.set("collection", collection);
        if (budget) params.set("budget", budget);
        if (sort !== "relevance") params.set("sort", sort);
        if (confirmedPin?.lat && confirmedPin?.lng) {
          params.set("pinLat", String(confirmedPin.lat));
          params.set("pinLng", String(confirmedPin.lng));
        }

        const res = await fetch(`/api/restaurants?${params.toString()}`, { cache: "no-store" });
        if (!res.ok || !active) return;
        const data = await res.json();
        const nextRestaurants: Restaurant[] = data.restaurants || [];
        const nextDishes: MatchingDish[] = data.matchingDishes || [];
        setRestaurants(nextRestaurants);
        setMatchingDishes(nextDishes);
        if (data.promos) setPromos(data.promos);

        const trimmedQ = debouncedQuery.trim();
        if (
          trimmedQ.length >= 2 &&
          nextRestaurants.length === 0 &&
          nextDishes.length === 0 &&
          lastLoggedZeroRef.current !== trimmedQ.toLowerCase()
        ) {
          lastLoggedZeroRef.current = trimmedQ.toLowerCase();
          void fetch("/api/analytics", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              eventType: "zero_result_search",
              query: trimmedQ,
              meta: { cuisine, budget, vegOnly },
            }),
          }).catch(() => {});
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    void fetchFiltered();
    return () => {
      active = false;
    };
  }, [debouncedQuery, cuisine, vegOnly, minRating, maxTime, collection, budget, sort, confirmedPin?.lat, confirmedPin?.lng]);

  useEffect(() => {
    if (!user) {
      setRecentOrders([]);
      setSavedGroupCarts([]);
      return;
    }
    let active = true;
    fetch("/api/orders", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { orders: [] }))
      .then((data) => {
        if (active) setRecentOrders(data.orders || []);
      })
      .catch(() => {});

    fetch("/api/group-carts", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { groupCarts: [] }))
      .then((data) => {
        if (active) setSavedGroupCarts((data.groupCarts || []).slice(0, 3));
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [user]);

  const activeLiveOrder = recentOrders.find((o) =>
    ["placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(o.status)
  );
  const reorderableOrders = recentOrders.filter((o) => o.status === "delivered").slice(0, 3);
  const topChainRestaurants = [...initialRestaurants]
    .filter((r) => r.isOpen)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 6);

  const deliverableCount = Object.values(deliveryZones).filter((z) => z.deliverable).length;
  const zoneTotalCount = Object.keys(deliveryZones).length;

  const scrollShelf = (ref: React.RefObject<HTMLDivElement | null>, dir: "left" | "right") => {
    if (!ref.current) return;
    ref.current.scrollBy({ left: dir === "left" ? -340 : 340, behavior: "smooth" });
  };

  const handleCopyPromo = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    showToast(`Copied promo code ${code}! Apply at checkout.`, "success");
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleOrderTogetherAgain = async (groupCart: GroupCart) => {
    setCloningGroupId(groupCart.id);
    try {
      const res = await fetch("/api/group-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloneFromGroupId: groupCart.id,
          newHeadcount: groupCart.targetHeadcount || 4,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not clone team lunch room", "error");
        return;
      }
      showToast("Fresh team lunch room ready — members can pick meals now!", "success");
      router.push(`/group/${data.groupCart.code}`);
    } finally {
      setCloningGroupId(null);
    }
  };

  const resetFilters = () => {
    setCuisine("all");
    setVegOnly(false);
    setMinRating(0);
    setMaxTime(0);
    setCollection("");
    setBudget("");
    setSort("relevance");
    setSearchQuery("");
  };

  const hasActiveFilters =
    cuisine !== "all" ||
    vegOnly ||
    minRating > 0 ||
    maxTime > 0 ||
    collection !== "" ||
    budget !== "" ||
    sort !== "relevance" ||
    searchQuery.trim() !== "";

  const activePinText = confirmedPin.confirmed
    ? `${confirmedPin.area}${confirmedPin.gateName ? ` • ${confirmedPin.gateName}` : ""}`
    : selectedAddress
    ? selectedAddress.label
    : confirmedPin.area || "Indiranagar, Bengaluru";

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-6 sm:px-6">
      {/* Live Order Banner */}
      {activeLiveOrder ? (
        <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
          <Link
            href={`/orders/${activeLiveOrder.id}`}
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-600 via-emerald-500 to-teal-600 px-5 py-3.5 text-white shadow-lg shadow-emerald-600/20 transition hover:brightness-105"
          >
            <div className="flex items-center gap-3">
              <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <span className="animate-pulse-ring absolute inset-0 rounded-xl bg-white/40" />
                <Radio className="relative h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-100">
                  <span>Live Order #{activeLiveOrder.orderNumber}</span>
                  <span>•</span>
                  <span>{getStatusMeta(activeLiveOrder.status).label}</span>
                </div>
                <p className="text-sm font-bold">
                  {activeLiveOrder.restaurantName} —{" "}
                  {activeLiveOrder.fulfillmentType === "pickup" ? (
                    <>
                      {t(locale, "pickupCodeLabel")}{" "}
                      <span className="font-mono underline">{activeLiveOrder.pickupCode}</span>
                    </>
                  ) : (
                    <>
                      {t(locale, "deliveryOtp")}{" "}
                      <span className="font-mono underline">{activeLiveOrder.deliveryOtp}</span>
                    </>
                  )}
                </p>
              </div>
            </div>
            <span className="rounded-xl bg-white px-4 py-2 text-xs font-extrabold text-emerald-700 shadow-xs">
              Track Order →
            </span>
          </Link>
        </motion.div>
      ) : null}

      {/* Hero Discovery Banner */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-[28px] border border-slate-200 bg-slate-900 shadow-lg dark:border-slate-800"
      >
        <img
          src="/images/hero-banner.jpg"
          alt="Fresh gourmet meals delivered across Bengaluru"
          className="absolute inset-0 h-full w-full object-cover opacity-50"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-slate-950/40" />

        <div className="relative z-10 grid gap-6 p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="space-y-4 lg:col-span-8">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsDoorMapOpen(true)}
                className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/25"
              >
                <MapPin className="h-3.5 w-3.5 text-[#FF5A36]" />
                {t(locale, "deliveringTo")}{" "}
                <span className="font-extrabold text-amber-300">{activePinText}</span>
              </button>
              {zoneTotalCount > 0 ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-3 py-1 text-[11px] font-extrabold text-emerald-300 backdrop-blur-md">
                  <CheckCircle2 className="h-3 w-3" />
                  {deliverableCount}/{zoneTotalCount} kitchens reach your pin
                </span>
              ) : null}
            </div>

            <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
              Order fresh food from{" "}
              <span className="text-[#FF5A36]">Bengaluru&apos;s finest kitchens.</span>
            </h1>

            <p className="max-w-xl text-sm text-slate-200">
              Free OpenFreeMap doorstep check before ordering, Office Lunch group rooms, under-₹250 all-in meals & self-pickup counters.
            </p>

            {/* Composite Search + Doorstep Check CTA */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#FF5A36]" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search for Biryani, Pizza, ₹250 bowls, or kitchens..."
                  className="w-full rounded-2xl border border-white/15 bg-white py-3.5 pl-11 pr-4 text-sm font-medium text-slate-900 shadow-lg outline-none placeholder:text-slate-400 focus:ring-2 focus:ring-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsDoorMapOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl border border-emerald-400/50 bg-emerald-600/95 px-4 py-3.5 text-xs font-extrabold text-white shadow-lg transition hover:bg-emerald-500"
              >
                <Navigation className="h-4 w-4" />
                {t(locale, "canKitchenDeliver")}
              </button>
              <button
                type="button"
                onClick={() => setIsCommandOpen(true)}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] px-4 py-3.5 text-xs font-extrabold text-white shadow-lg shadow-[#FF5A36]/30 transition hover:bg-[#E64827]"
              >
                <Sparkles className="h-4 w-4" />
                Quick Finder
              </button>
            </div>
          </div>

          {/* Right Highlight Promo Card */}
          <div className="hidden lg:col-span-4 lg:flex lg:flex-col lg:gap-3">
            <div className="rounded-2xl border border-white/15 bg-white/10 p-5 text-white backdrop-blur-md">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-300">
                <BadgePercent className="h-4 w-4" />
                Welcome Deal
              </div>
              <p className="mt-1.5 text-xl font-black">Flat 25% OFF</p>
              <p className="mt-1 text-xs text-slate-200">On your first order above ₹249 with code WELCOME25</p>
              <button
                type="button"
                onClick={() => handleCopyPromo("WELCOME25")}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 font-mono text-xs font-extrabold text-slate-900 transition hover:bg-[#FFF1ED] hover:text-[#FF5A36]"
              >
                {copiedCode === "WELCOME25" ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedCode === "WELCOME25" ? "COPIED" : "COPY WELCOME25"}
              </button>
            </div>
          </div>
        </div>
      </motion.section>

      {/* "What's on your mind?" Circular Food Carousel */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            What&apos;s on your mind?
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollShelf(mindScrollRef, "left")}
              aria-label="Scroll cuisines left"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollShelf(mindScrollRef, "right")}
              aria-label="Scroll cuisines right"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div ref={mindScrollRef} className="no-scrollbar flex gap-5 overflow-x-auto pb-2">
          {MIND_CUISINES.map((item) => {
            const active = cuisine === item.id;
            return (
              <motion.button
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.96 }}
                key={item.id}
                type="button"
                onClick={() => setCuisine(active && item.id !== "all" ? "all" : item.id)}
                className="group flex w-24 shrink-0 flex-col items-center gap-2 text-center sm:w-28"
              >
                <div
                  className={`h-20 w-20 overflow-hidden rounded-full p-1 transition sm:h-24 sm:w-24 ${
                    active
                      ? "bg-gradient-to-tr from-[#FF5A36] to-amber-400 shadow-lg shadow-[#FF5A36]/25"
                      : "bg-slate-200/80 group-hover:bg-[#FF5A36]/40 dark:bg-slate-800"
                  }`}
                >
                  <img src={item.image} alt={item.label} className="h-full w-full rounded-full object-cover" />
                </div>
                <span
                  className={`text-xs font-bold transition ${
                    active
                      ? "text-[#FF5A36]"
                      : "text-slate-700 group-hover:text-slate-900 dark:text-slate-300 dark:group-hover:text-white"
                  }`}
                >
                  {item.label}
                </span>
              </motion.button>
            );
          })}
        </div>
      </section>

      {/* "Top restaurant chains in Bengaluru" Horizontal Shelf */}
      {!hasActiveFilters ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Top restaurant chains in Bengaluru
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Highest-rated open kitchens with fast prep & verified hygiene disclosures
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollShelf(topChainsScrollRef, "left")}
                aria-label="Scroll chains left"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollShelf(topChainsScrollRef, "right")}
                aria-label="Scroll chains right"
                className="flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div ref={topChainsScrollRef} className="no-scrollbar flex gap-5 overflow-x-auto pb-2">
            {topChainRestaurants.map((rest) => (
              <motion.div
                key={`chain_${rest.id}`}
                whileHover={{ y: -3, scale: 0.99 }}
                className="w-64 shrink-0 sm:w-72"
              >
                <Link href={`/restaurants/${rest.slug}`} className="group block">
                  <div className="relative h-44 w-full overflow-hidden rounded-2xl bg-slate-100 shadow-sm dark:bg-slate-800">
                    <img
                      src={rest.coverImage}
                      alt={rest.name}
                      className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />
                    {rest.offerBanner ? (
                      <span className="absolute bottom-2.5 left-3 right-3 truncate text-sm font-black uppercase tracking-tight text-white drop-shadow">
                        {rest.offerBanner}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2.5 px-1">
                    <h3 className="truncate text-base font-extrabold text-slate-900 group-hover:text-[#FF5A36] dark:text-white">
                      {rest.name}
                    </h3>
                    <div className="mt-0.5 flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Star className="h-3 w-3 fill-white" />
                      </span>
                      <span>{rest.rating.toFixed(1)}</span>
                      <span>•</span>
                      <span>{rest.avgDeliveryMins + rest.busyExtraMins} mins</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      {rest.cuisines.join(", ")}
                    </p>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Reorder + Order Together Again + Offers Row */}
      {(reorderableOrders.length > 0 || savedGroupCarts.length > 0 || promos.length > 0) && (
        <section id="offers" className="scroll-mt-20 space-y-4">
          {reorderableOrders.length > 0 ? (
            <div className="space-y-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Smart Reorder (Checks live prices & sold-out dishes)
              </h2>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {reorderableOrders.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={o.restaurantImage || "/images/rest-spice-route.jpg"}
                        alt={o.restaurantName || "Restaurant"}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                          {o.restaurantName}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {(o.items || []).map((it) => `${it.quantity}× ${it.itemName}`).join(", ")}
                        </p>
                        <p className="font-mono text-[11px] font-bold text-[#FF5A36]">
                          {formatINR(o.totalPaise)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReorderModalOrderId(o.id)}
                      className="flex shrink-0 items-center gap-1 rounded-xl border border-[#FF5A36] bg-[#FFF1ED] px-3 py-2 text-xs font-extrabold text-[#FF5A36] transition hover:bg-[#FF5A36] hover:text-white dark:bg-[#2a1714]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reorder
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {savedGroupCarts.length > 0 ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Order Together Again — Saved Team Lunches
                </h2>
                <Link href="/orders" className="text-xs font-bold text-[#FF5A36] hover:underline">
                  Manage Teams →
                </Link>
              </div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {savedGroupCarts.map((gc) => (
                  <div
                    key={gc.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/50 dark:bg-indigo-950/20"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-slate-900 dark:text-white">
                        {gc.title || gc.restaurantName}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {gc.restaurantName} • {gc.targetHeadcount || 4} people
                        {gc.perPersonBudgetPaise ? ` • Cap ${formatINR(gc.perPersonBudgetPaise)}/person` : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={cloningGroupId === gc.id}
                      onClick={() => void handleOrderTogetherAgain(gc)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-indigo-600 px-3 py-2 text-[11px] font-extrabold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                    >
                      <Users className="h-3.5 w-3.5" />
                      {cloningGroupId === gc.id ? "Creating..." : "Order Again"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {promos.length > 0 ? (
            <div className="no-scrollbar flex items-center gap-3 overflow-x-auto pb-1">
              {promos.map((promo) => (
                <button
                  key={promo.id}
                  type="button"
                  onClick={() => handleCopyPromo(promo.code)}
                  className="flex shrink-0 items-center gap-3 rounded-2xl border border-dashed border-[#FF5A36]/45 bg-[#FFF1ED]/70 px-4 py-2.5 text-left transition hover:border-[#FF5A36] dark:bg-[#24130f]"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FF5A36] text-white">
                    <Tag className="h-4 w-4" />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-[#FF5A36]">{promo.code}</span>
                      {copiedCode === promo.code ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3 text-slate-400" />
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      {promo.title}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          ) : null}
        </section>
      )}

      {/* Matching Dishes / Budget All-In Dishes Section */}
      {matchingDishes.length > 0 ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {budget === "under_250"
                  ? t(locale, "budgetUnder250")
                  : budget === "under_600_two"
                  ? t(locale, "budgetTwoUnder600")
                  : `Matching Dishes for "${debouncedQuery}"`}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any dish to open its shareable link with portion size, spice controls & allergens.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-400">{matchingDishes.length} dishes</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {matchingDishes.slice(0, 9).map((dish) => (
              <Link
                key={dish.id}
                href={`/dishes/${dish.id}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xs transition hover:border-[#FF5A36]/50 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <img
                    src={dish.imageUrl}
                    alt={dish.name}
                    className="h-14 w-14 shrink-0 rounded-xl object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <DietaryBadge tag={dish.dietaryTag} />
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">{dish.name}</h3>
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {dish.restaurantName} {dish.portionSize ? `• ${dish.portionSize}` : ""}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono text-xs font-bold">
                      <span className="text-[#FF5A36]">{formatINR(dish.pricePaise)}</span>
                      {dish.estimatedAllInPaise ? (
                        <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          ~{formatINR(dish.estimatedAllInPaise)} all-in
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#FF5A36] dark:border-slate-700">
                  View
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      {/* Main Discovery Grid with Sticky Filter Bar */}
      <section className="space-y-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
                Restaurants with online food delivery in Bengaluru
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {loading
                  ? "Updating kitchens..."
                  : `${restaurants.length} kitchen${restaurants.length === 1 ? "" : "s"} matching your criteria`}
              </p>
            </div>
            {hasActiveFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-extrabold text-[#FF5A36] hover:underline"
              >
                Clear All Filters
              </button>
            ) : null}
          </div>

          {/* Sticky Filter Pill Bar */}
          <div className="sticky top-16 z-30 -mx-4 border-y border-slate-200/70 bg-[#F8FAFC]/95 px-4 py-3 backdrop-blur-md sm:-mx-6 sm:px-6 dark:border-slate-800 dark:bg-[#0B0F17]/95">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setBudget((b) => (b === "under_250" ? "" : "under_250"))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    budget === "under_250"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {t(locale, "budgetUnder250")}
                </button>

                <button
                  type="button"
                  onClick={() => setBudget((b) => (b === "under_600_two" ? "" : "under_600_two"))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    budget === "under_600_two"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {t(locale, "budgetTwoUnder600")}
                </button>

                <button
                  type="button"
                  onClick={() => setMaxTime((v) => (v === 25 ? 0 : 25))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    maxTime === 25
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Zap className="h-3.5 w-3.5 text-amber-500" />
                  Fast Delivery (≤25m)
                </button>

                <button
                  type="button"
                  onClick={() => setMinRating((r) => (r === 4.2 ? 0 : 4.2))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    minRating === 4.2
                      ? "border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-slate-900"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  Ratings 4.2+
                </button>

                <button
                  type="button"
                  onClick={() => setVegOnly((v) => !v)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    vegOnly
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <Leaf className="h-3.5 w-3.5" />
                  Pure Veg
                </button>

                <button
                  type="button"
                  onClick={() => setCollection((c) => (c === "offers" ? "" : "offers"))}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                    collection === "offers"
                      ? "border-[#FF5A36] bg-[#FF5A36] text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  <BadgePercent className="h-3.5 w-3.5" />
                  Offers
                </button>
              </div>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                aria-label="Sort restaurants"
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="relevance">Sort: Relevance</option>
                <option value="rating">Sort: Rating High-Low</option>
                <option value="delivery_time">Sort: Delivery Time</option>
                <option value="cost_low">Sort: Cost Low-High</option>
              </select>
            </div>
          </div>
        </div>

        {restaurants.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-base font-bold text-slate-800 dark:text-white">
              No kitchens match these filters right now
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Reset filters or browse all approved restaurants across Bengaluru.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-xl bg-[#FF5A36] px-5 py-2.5 text-xs font-extrabold text-white"
            >
              Show All Kitchens
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((rest) => {
              const isFav = favoriteIds.includes(rest.id);
              const zone = deliveryZones[rest.id];
              const effectiveMins = rest.avgDeliveryMins + (rest.busyExtraMins || 0);

              return (
                <motion.div
                  key={rest.id}
                  whileHover={{ y: -4 }}
                  transition={{ type: "spring", stiffness: 360, damping: 24 }}
                  className={`group relative flex flex-col overflow-hidden rounded-3xl border bg-white shadow-sm transition-shadow hover:shadow-xl dark:bg-slate-900 ${
                    !rest.isOpen
                      ? "border-rose-200/80 opacity-95 dark:border-rose-900/40"
                      : "border-slate-200/80 dark:border-slate-800"
                  }`}
                >
                  {/* Food Image + Gradient Overlay */}
                  <div className="relative h-52 overflow-hidden bg-slate-100 dark:bg-slate-800">
                    <Link href={`/restaurants/${rest.slug}`} className="block h-full w-full">
                      <img
                        src={rest.coverImage}
                        alt={rest.name}
                        className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${
                          !rest.isOpen ? "grayscale-[40%]" : ""
                        }`}
                      />
                    </Link>

                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent" />

                    {/* Top badges */}
                    <div className="absolute left-3 right-3 top-3 flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rest.isPureVeg ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600/95 px-2.5 py-1 text-[11px] font-extrabold text-white shadow-xs">
                            <Leaf className="h-3 w-3" />
                            Pure Veg
                          </span>
                        ) : null}
                        {rest.busyExtraMins > 0 && rest.isOpen ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/95 px-2.5 py-1 text-[10px] font-extrabold text-white shadow-xs">
                            <AlertCircle className="h-3 w-3" />
                            +{rest.busyExtraMins}m Busy
                          </span>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => void toggleFavorite(rest.id)}
                        aria-label={`Favorite ${rest.name}`}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-slate-700 shadow-xs backdrop-blur transition hover:scale-110 dark:bg-slate-900/90 dark:text-slate-200"
                      >
                        <Heart className={`h-4 w-4 ${isFav ? "fill-rose-500 text-rose-500" : ""}`} />
                      </button>
                    </div>

                    {/* Bottom Offer Overlay */}
                    <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                      {rest.offerBanner ? (
                        <span className="truncate text-sm font-black uppercase tracking-tight text-white drop-shadow">
                          {rest.offerBanner}
                        </span>
                      ) : (
                        <span />
                      )}
                      {!rest.isOpen ? (
                        <span className="shrink-0 rounded-lg bg-rose-600 px-2 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          {t(locale, "closedNow")}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {/* Card Details */}
                  <Link href={`/restaurants/${rest.slug}`} className="flex flex-1 flex-col justify-between p-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="truncate text-base font-extrabold text-slate-900 group-hover:text-[#FF5A36] dark:text-white">
                          {rest.name}
                        </h3>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-1.5 py-0.5 text-xs font-extrabold text-white">
                          {rest.rating.toFixed(1)}
                          <Star className="h-3 w-3 fill-white" />
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#FF5A36]" />
                          {effectiveMins} mins
                        </span>
                        <span className="text-slate-300 dark:text-slate-600">•</span>
                        <span>{formatINR(rest.costForTwoPaise)} for two</span>
                      </div>

                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {rest.cuisines.join(", ")}
                      </p>

                      {/* Doorstep Pin Delivery Zone / Reopen Info Pill */}
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {!rest.isOpen ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            {t(locale, "reopensAt")}: {rest.nextOpenAt || rest.openingHoursText} • Open alternatives inside
                          </span>
                        ) : zone?.deliverable ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <CheckCircle2 className="h-3 w-3" />
                            {t(locale, "deliversToDoor")} ({zone.distanceKm} km)
                          </span>
                        ) : zone && !zone.deliverable ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            <Store className="h-3 w-3" />
                            {rest.supportsPickup
                              ? `Outside zone (${zone.distanceKm} km) • Pickup ready`
                              : `Outside ${rest.deliveryRadiusKm} km delivery zone`}
                          </span>
                        ) : rest.supportsPickup ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            <Store className="h-3 w-3 text-[#FF5A36]" />
                            Delivery & Self Pickup
                          </span>
                        ) : null}
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <span className="truncate">{rest.address}</span>
                      <span className="shrink-0 font-bold text-[#FF5A36]">
                        {rest.deliveryFeePaise === 0 ? "Free Delivery" : `${formatINR(rest.deliveryFeePaise)} fee`}
                      </span>
                    </div>
                  </Link>
                </motion.div>
              );
            })}
          </div>
        )}
      </section>

      <SmartReorderModal
        orderId={reorderModalOrderId}
        onClose={() => setReorderModalOrderId(null)}
      />
    </div>
  );
}
