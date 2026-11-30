"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Heart,
  Info,
  Leaf,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Tag,
  Users,
  X,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { DishCustomizerModal } from "@/components/customer/DishCustomizerModal";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR } from "@/lib/format";
import { t } from "@/lib/i18n";
import type { MenuCategory, MenuItem, PromoCode, Restaurant, Review } from "@/lib/types";

export function RestaurantDetailView({
  restaurant,
  categories,
  items,
  reviews,
  promos,
  comparableKitchens = [],
}: {
  restaurant: Restaurant;
  categories: MenuCategory[];
  items: MenuItem[];
  reviews: Review[];
  promos: PromoCode[];
  comparableKitchens?: Restaurant[];
}) {
  const router = useRouter();
  const {
    user,
    locale,
    confirmedPin,
    deliveryZones,
    setIsDoorMapOpen,
    favoriteIds,
    toggleFavorite,
    addToCart,
    updateCartQuantity,
    cart,
    cartCount,
    cartSubtotalPaise,
    cartRestaurantId,
    setIsCartOpen,
    setIsAuthModalOpen,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<"menu" | "reviews">("menu");
  const [menuQuery, setMenuQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [bestsellerOnly, setBestsellerOnly] = useState(false);
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [showGroupLauncher, setShowGroupLauncher] = useState(false);
  const [officeMode, setOfficeMode] = useState(true);
  const [groupTitle, setGroupTitle] = useState(`${restaurant.name} Team Lunch`);
  const [perPersonBudget, setPerPersonBudget] = useState("300");
  const [deadlineMins, setDeadlineMins] = useState("45");
  const [targetHeadcount, setTargetHeadcount] = useState("5");
  const [invitedMembersText, setInvitedMembersText] = useState("Aarav, Priya, Vikram");
  const [isReusableTemplate, setIsReusableTemplate] = useState(true);
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});

  const isFav = favoriteIds.includes(restaurant.id);
  const zone = deliveryZones[restaurant.id];
  const effectiveEta = restaurant.avgDeliveryMins + (restaurant.busyExtraMins || 0);

  const filteredItems = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (vegOnly && item.dietaryTag !== "veg" && item.dietaryTag !== "vegan") return false;
      if (bestsellerOnly && !item.isBestseller) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [items, menuQuery, vegOnly, bestsellerOnly]);

  const handleQuickAddOrCustomize = (item: MenuItem) => {
    if (!restaurant.isOpen) {
      showToast(
        `${restaurant.name} is closed until ${restaurant.nextOpenAt || "later"}. Check open alternatives above.`,
        "error"
      );
      return;
    }
    if (!item.isAvailable) {
      showToast(`${item.name} is sold out right now.`, "error");
      return;
    }
    if (item.modifierGroups.length > 0) {
      setCustomizingItem(item);
      return;
    }
    addToCart({
      menuItemId: item.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      name: item.name,
      imageUrl: item.imageUrl,
      dietaryTag: item.dietaryTag,
      basePricePaise: item.pricePaise,
      quantity: 1,
      selectedModifiers: [],
      unitPricePaise: item.pricePaise,
    });
  };

  const handleShareDish = async (item: MenuItem) => {
    const url = `${window.location.origin}/dishes/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${item.name} — ${restaurant.name}`,
          text: `${item.name} (${formatINR(item.pricePaise)}) on SwiftBite`,
          url,
        });
      } else {
        await navigator.clipboard?.writeText(url);
      }
      showToast(`Dish link copied: /dishes/${item.id}`, "success");
    } catch {
      await navigator.clipboard?.writeText(url).catch(() => {});
      showToast(`Dish link copied: /dishes/${item.id}`, "success");
    }
  };

  const handleStartGroupOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user) {
      setIsAuthModalOpen(true);
      showToast("Sign in to host an Office Lunch / Group Order", "info");
      return;
    }
    setCreatingGroup(true);
    try {
      const invitedMembers = invitedMembersText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/group-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          title: groupTitle.trim() || `${restaurant.name} Team Order`,
          splitMode: "itemized",
          isOfficeLunch: officeMode,
          perPersonBudgetRupees: officeMode ? Number(perPersonBudget) || 300 : undefined,
          deadlineMins: officeMode ? Number(deadlineMins) || 45 : undefined,
          invitedMembers: officeMode ? invitedMembers : [],
          isReusableTemplate: officeMode ? isReusableTemplate : false,
          targetHeadcount: Number(targetHeadcount) || 4,
          initialItems:
            cartRestaurantId === restaurant.id
              ? cart.map((c) => ({
                  menuItemId: c.menuItemId,
                  quantity: c.quantity,
                  selectedModifiers: c.selectedModifiers,
                  notes: c.notes,
                }))
              : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create group room", "error");
        return;
      }
      router.push(`/group/${data.groupCart.code}`);
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-28 sm:px-6">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
        <Link href="/" className="hover:text-[#FF5A36]">
          Home
        </Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span>Bengaluru</span>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="truncate font-bold text-slate-700 dark:text-slate-200">{restaurant.name}</span>
      </nav>

      {/* Closed Kitchen Explanation + Comparable Open Kitchens Banner */}
      {!restaurant.isOpen ? (
        <div className="space-y-4 rounded-3xl border border-rose-200 bg-rose-50/90 p-5 dark:border-rose-900/50 dark:bg-rose-950/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1 text-xs font-black text-white">
                <Clock className="h-3.5 w-3.5" />
                {t(locale, "closedNow")}
              </span>
              <h2 className="mt-2 text-lg font-black text-slate-900 dark:text-white">
                {restaurant.name} {t(locale, "reopensAt")}:{" "}
                <span className="text-rose-700 dark:text-rose-300">
                  {restaurant.nextOpenAt || restaurant.openingHoursText || "Tomorrow, 11:00 AM"}
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Regular hours: {restaurant.openingHoursText}. You can browse this menu or order immediately from comparable open kitchens below.
              </p>
            </div>
          </div>

          {comparableKitchens.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {t(locale, "comparableOpenNow")}
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {comparableKitchens.map((alt) => (
                  <Link
                    key={alt.id}
                    href={`/restaurants/${alt.slug}`}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900"
                  >
                    <img
                      src={alt.coverImage}
                      alt={alt.name}
                      className="h-12 w-12 shrink-0 rounded-xl object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-slate-900 dark:text-white">{alt.name}</p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        ★ {alt.rating.toFixed(1)} • {alt.avgDeliveryMins + alt.busyExtraMins} mins
                      </p>
                      <span className="text-[11px] font-bold text-[#FF5A36]">Order now →</span>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Busy Mode Notice */}
      {restaurant.isOpen && (restaurant.busyExtraMins > 0 || !restaurant.scheduledSlotsEnabled) ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Kitchen Busy Mode Active:
              {restaurant.busyExtraMins > 0 ? ` +${restaurant.busyExtraMins} mins added to prep estimate.` : ""}
              {!restaurant.scheduledSlotsEnabled ? " Scheduled slots temporarily paused — ASAP orders open." : ""}
            </span>
          </div>
          <span className="font-mono text-[11px] font-black">Updated ETA: {effectiveEta} mins</span>
        </div>
      ) : null}

      {/* Doorstep Delivery Check & Self-Pickup Banner */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs ${
          zone && !zone.deliverable
            ? "border-amber-200 bg-amber-50/90 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
            : "border-emerald-200 bg-emerald-50/90 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {zone && !zone.deliverable ? (
            <Store className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          )}
          <div>
            <p className="font-extrabold">
              {zone
                ? zone.deliverable
                  ? `${t(locale, "deliversToDoor")} (${zone.distanceKm} km from ${confirmedPin.area || "your pin"})`
                  : `${t(locale, "outsideZonePickup")} (${zone.distanceKm} km away vs ${restaurant.deliveryRadiusKm} km radius)`
                : `Delivery radius: ${restaurant.deliveryRadiusKm} km${restaurant.supportsPickup ? " • Self Pickup supported" : ""}`}
            </p>
            {restaurant.supportsPickup ? (
              <p className="text-[11px] opacity-85">
                Pickup Counter: {restaurant.pickupInstructions || restaurant.address} (No delivery fee)
              </p>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsDoorMapOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-[11px] font-extrabold text-slate-900 shadow-2xs transition hover:text-[#FF5A36] dark:bg-slate-800 dark:text-white"
        >
          <Navigation className="h-3.5 w-3.5 text-[#FF5A36]" />
          {zone ? "Change Door Pin" : t(locale, "canKitchenDeliver")}
        </button>
      </div>

      {/* Layered Kitchen Summary Card */}
      <div className="rounded-[30px] bg-gradient-to-b from-slate-200/70 to-slate-200/25 p-3 dark:from-slate-800/80 dark:to-slate-900/50">
        <section className="overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-900">
          <div className="grid md:grid-cols-12">
            <div className="relative h-56 md:col-span-4 md:h-auto">
              <img
                src={restaurant.coverImage}
                alt={restaurant.name}
                className={`h-full w-full object-cover ${!restaurant.isOpen ? "grayscale-[35%]" : ""}`}
              />
              {restaurant.isPureVeg ? (
                <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white shadow">
                  <Leaf className="h-3 w-3" />
                  100% Pure Veg
                </span>
              ) : null}
              {restaurant.offerBanner ? (
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent px-4 py-3">
                  <span className="text-xs font-black uppercase tracking-wide text-amber-300">
                    {restaurant.offerBanner}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="flex flex-col justify-between space-y-4 p-6 md:col-span-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">
                      {restaurant.name}
                    </h1>
                    {!restaurant.isOpen ? (
                      <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                        {t(locale, "closedNow")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-sm font-semibold text-[#FF5A36] underline decoration-[#FF5A36]/40 underline-offset-4">
                    {restaurant.cuisines.join(", ")}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {restaurant.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void toggleFavorite(restaurant.id)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition hover:border-rose-300 hover:bg-rose-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-rose-950/40"
                  aria-label="Toggle favorite"
                >
                  <Heart className={`h-5 w-5 ${isFav ? "fill-rose-500 text-rose-500" : ""}`} />
                </button>
              </div>

              {/* Metric Strip */}
              <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/70">
                <div className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                    <Star className="h-3 w-3 fill-white" />
                  </span>
                  <span>
                    {restaurant.rating.toFixed(1)} ({restaurant.reviewCount} ratings)
                  </span>
                </div>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatINR(restaurant.costForTwoPaise)} for two
                </span>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Clock className="h-4 w-4 text-[#FF5A36]" />
                  <span>{effectiveEta} mins</span>
                </div>
                <span className="text-slate-300 dark:text-slate-600">•</span>
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Hours: {restaurant.openingHoursText}
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3.5 w-3.5 text-[#FF5A36]" />
                  <span>Outlet: {restaurant.address}</span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGroupLauncher(true)}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 shadow-2xs transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Users className="h-4 w-4 text-[#FF5A36]" />
                    Start Office Lunch / Group Cart
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Deals for You */}
      {promos.length > 0 ? (
        <section className="space-y-2.5">
          <h2 className="text-base font-black text-slate-900 dark:text-white">Deals for you</h2>
          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
            {promos.slice(0, 4).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(p.code);
                  showToast(`Copied coupon ${p.code}!`, "success");
                }}
                className="flex min-w-[230px] shrink-0 items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-[#FF5A36]/60 dark:border-slate-800 dark:bg-slate-900"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1ED] text-[#FF5A36] dark:bg-[#2a1714]">
                  <Tag className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-black text-slate-900 dark:text-white">{p.title}</p>
                  <p className="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    USE <span className="text-[#FF5A36]">{p.code}</span>
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Menu vs Reviews Tab & Search Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab("menu")}
            className={`rounded-full px-5 py-2 text-sm font-bold transition ${
              tab === "menu"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Menu ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("reviews")}
            className={`rounded-full px-5 py-2 text-sm font-bold transition ${
              tab === "reviews"
                ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            Reviews ({reviews.length})
          </button>
        </div>

        {tab === "menu" ? (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={menuQuery}
                onChange={(e) => setMenuQuery(e.target.value)}
                placeholder="Search for dishes..."
                className="rounded-xl border border-slate-200 bg-white py-2 pl-8 pr-3 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={() => setVegOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                vegOnly
                  ? "border-emerald-600 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              Pure Veg
            </button>
            <button
              type="button"
              onClick={() => setBestsellerOnly((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                bestsellerOnly
                  ? "border-amber-500 bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              Bestsellers
            </button>
          </div>
        ) : null}
      </div>

      {tab === "menu" ? (
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Category Anchor Sidebar */}
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
              <p className="px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Categories
              </p>
              <div className="space-y-1">
                {categories.map((cat) => {
                  const count = filteredItems.filter((i) => i.categoryId === cat.id).length;
                  return (
                    <a
                      key={cat.id}
                      href={`#cat-${cat.id}`}
                      className="flex items-center justify-between rounded-xl px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 hover:text-[#FF5A36] dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      <span>{cat.name}</span>
                      <span className="font-mono text-[11px] text-slate-400">{count}</span>
                    </a>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Collapsible Dish Sections */}
          <div className="space-y-6 lg:col-span-9">
            {categories.map((cat) => {
              const catItems = filteredItems.filter((i) => i.categoryId === cat.id);
              if (catItems.length === 0) return null;
              const isCollapsed = collapsedCats[cat.id];

              return (
                <section
                  key={cat.id}
                  id={`cat-${cat.id}`}
                  className="scroll-mt-24 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedCats((prev) => ({ ...prev, [cat.id]: !prev[cat.id] }))
                    }
                    className="flex w-full items-center justify-between text-left"
                  >
                    <h2 className="flex items-center gap-2 text-lg font-black text-slate-900 dark:text-white">
                      <span>{cat.name}</span>
                      <span className="font-mono text-sm font-bold text-slate-400">
                        ({catItems.length})
                      </span>
                    </h2>
                    <ChevronDown
                      className={`h-5 w-5 text-slate-500 transition-transform ${
                        isCollapsed ? "-rotate-90" : ""
                      }`}
                    />
                  </button>

                  {!isCollapsed ? (
                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {catItems.map((item) => {
                        const simpleCartEntry =
                          item.modifierGroups.length === 0
                            ? cart.find((c) => c.menuItemId === item.id)
                            : null;
                        const inCartQty = cart
                          .filter((c) => c.menuItemId === item.id)
                          .reduce((s, c) => s + c.quantity, 0);

                        const hasDisclosures =
                          Boolean(item.portionSize) ||
                          Boolean(item.ingredients) ||
                          (item.allergens && item.allergens.length > 0);

                        return (
                          <div
                            key={item.id}
                            className={`flex items-start justify-between gap-4 py-5 first:pt-2 last:pb-1 ${
                              item.isAvailable ? "" : "opacity-60"
                            }`}
                          >
                            {/* Left Info Column */}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex flex-wrap items-center gap-2">
                                <DietaryBadge tag={item.dietaryTag} />
                                {item.isBestseller ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#FF5A36]">
                                    <Sparkles className="h-3 w-3" />
                                    Bestseller
                                  </span>
                                ) : null}
                                {item.spiceLevel >= 2 ? (
                                  <span className="inline-flex items-center text-[11px] font-bold text-rose-600 dark:text-rose-400">
                                    <Flame className="h-3 w-3" />
                                    Spicy
                                  </span>
                                ) : null}
                                {item.portionSize ? (
                                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                    {item.portionSize}
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex items-center gap-2">
                                <Link
                                  href={`/dishes/${item.id}`}
                                  className="text-base font-extrabold text-slate-900 transition hover:text-[#FF5A36] dark:text-white"
                                >
                                  {item.name}
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => void handleShareDish(item)}
                                  title="Share dish link"
                                  className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-[#FF5A36] dark:hover:bg-slate-800"
                                >
                                  <Share2 className="h-3.5 w-3.5" />
                                </button>
                              </div>

                              <p className="font-mono text-sm font-extrabold text-slate-900 dark:text-slate-100">
                                {formatINR(item.pricePaise)}
                              </p>

                              <p className="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                                {item.description}
                              </p>

                              {/* Kitchen Transparency: Ingredients & Allergens OR Explicit Missing Notice */}
                              {hasDisclosures ? (
                                <div className="space-y-1 pt-1">
                                  {item.ingredients ? (
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                      <span className="font-bold text-slate-700 dark:text-slate-300">
                                        Ingredients:
                                      </span>{" "}
                                      {item.ingredients}
                                    </p>
                                  ) : null}
                                  {item.allergens && item.allergens.length > 0 ? (
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-400">
                                        Allergens:
                                      </span>
                                      {item.allergens.map((alg) => (
                                        <span
                                          key={alg}
                                          className="rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                                        >
                                          {alg}
                                        </span>
                                      ))}
                                    </div>
                                  ) : null}
                                </div>
                              ) : (
                                <p className="inline-flex items-center gap-1 pt-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                                  <Info className="h-3 w-3 shrink-0" />
                                  {t(locale, "detailsMissing")}
                                </p>
                              )}

                              <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                                <span>
                                  {item.calories} kcal • ~{item.prepMins + (restaurant.busyExtraMins || 0)} mins
                                </span>
                                <Link
                                  href={`/dishes/${item.id}`}
                                  className="font-bold text-[#FF5A36] hover:underline"
                                >
                                  View / Share Dish →
                                </Link>
                              </div>
                            </div>

                            {/* Right Image + ADD / Stepper */}
                            <div className="flex w-32 shrink-0 flex-col items-center">
                              <Link
                                href={`/dishes/${item.id}`}
                                className="relative h-28 w-32 overflow-hidden rounded-2xl bg-slate-100 shadow-xs dark:bg-slate-800"
                              >
                                <img
                                  src={item.imageUrl}
                                  alt={item.name}
                                  className="h-full w-full object-cover"
                                />
                              </Link>

                              {simpleCartEntry && simpleCartEntry.quantity > 0 ? (
                                <div className="-mt-4 relative z-10 flex w-24 items-center justify-between rounded-xl border border-emerald-600 bg-white px-2 py-1.5 text-xs font-extrabold text-emerald-700 shadow-md dark:bg-slate-800 dark:text-emerald-400">
                                  <button
                                    type="button"
                                    onClick={() => updateCartQuantity(simpleCartEntry.cartItemId, -1)}
                                    className="rounded p-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                    aria-label={`Remove one ${item.name}`}
                                  >
                                    <Minus className="h-3.5 w-3.5" />
                                  </button>
                                  <span className="font-mono">{simpleCartEntry.quantity}</span>
                                  <button
                                    type="button"
                                    onClick={() => updateCartQuantity(simpleCartEntry.cartItemId, 1)}
                                    className="rounded p-0.5 hover:bg-emerald-50 dark:hover:bg-emerald-950"
                                    aria-label={`Add one ${item.name}`}
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <motion.button
                                  whileTap={{ scale: 0.96 }}
                                  type="button"
                                  disabled={!item.isAvailable || !restaurant.isOpen}
                                  onClick={() => handleQuickAddOrCustomize(item)}
                                  className={`-mt-4 relative z-10 flex w-24 items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-black shadow-md transition ${
                                    !item.isAvailable || !restaurant.isOpen
                                      ? "border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                                      : inCartQty > 0
                                      ? "border-emerald-600 bg-emerald-600 text-white"
                                      : "border-slate-200 bg-white text-emerald-600 hover:bg-emerald-50 dark:border-slate-700 dark:bg-slate-800 dark:text-emerald-400 dark:hover:bg-slate-700"
                                  }`}
                                >
                                  {!restaurant.isOpen ? (
                                    <span>CLOSED</span>
                                  ) : !item.isAvailable ? (
                                    <span>SOLD OUT</span>
                                  ) : inCartQty > 0 ? (
                                    <span>ADDED ({inCartQty})</span>
                                  ) : (
                                    <>
                                      <span>ADD</span>
                                      <Plus className="h-3.5 w-3.5" />
                                    </>
                                  )}
                                </motion.button>
                              )}

                              {item.modifierGroups.length > 0 ? (
                                <span className="mt-1.5 text-[10px] font-semibold text-slate-400">
                                  Customisable
                                </span>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : null}
                </section>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No verified customer reviews yet. Order and share the first rating!
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {reviews.map((rv) => (
                <div
                  key={rv.id}
                  className="space-y-2 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-900 dark:text-white">{rv.userName}</span>
                    <span className="flex items-center gap-1 rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      {rv.foodRating}.0 <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {rv.comment || "Rated food & delivery experience."}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Delivery Rating: {rv.deliveryRating}/5 • {formatDateTime(rv.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom Cart Strip */}
      {cartCount > 0 && cartRestaurantId === restaurant.id ? (
        <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2">
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex w-full items-center justify-between rounded-2xl bg-emerald-600 px-5 py-3.5 text-white shadow-2xl transition hover:bg-emerald-700"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/20">
                <ShoppingBag className="h-4 w-4" />
              </span>
              <div className="text-left">
                <p className="text-xs font-bold text-emerald-100">
                  {cartCount} item{cartCount === 1 ? "" : "s"} added
                </p>
                <p className="font-mono text-sm font-black">{formatINR(cartSubtotalPaise)}</p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs font-black text-emerald-700 shadow-xs">
              VIEW CART →
            </span>
          </button>
        </div>
      ) : null}

      {/* Office Lunch / Group Order Launcher Modal */}
      <AnimatePresence>
        {showGroupLauncher ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          >
            <motion.form
              initial={{ scale: 0.96, y: 12 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.96, y: 12 }}
              onSubmit={handleStartGroupOrder}
              className="w-full max-w-md space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    Start Group / Office Lunch Room
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Share an invite link, track per-person budgets, Ready status & ordering deadline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGroupLauncher(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-300">
                  Order / Team Title
                </label>
                <input
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  required
                />
              </div>

              <label className="flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs font-bold text-indigo-900 dark:border-indigo-900/50 dark:bg-indigo-950/30 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={officeMode}
                  onChange={(e) => setOfficeMode(e.target.checked)}
                />
                Enable Office Lunch Mode (Budget cap, deadline & Ready checklist)
              </label>

              {officeMode ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Per-Person Cap (₹)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={5000}
                      value={perPersonBudget}
                      onChange={(e) => setPerPersonBudget(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Deadline (mins)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={360}
                      value={deadlineMins}
                      onChange={(e) => setDeadlineMins(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Team Headcount
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={50}
                      value={targetHeadcount}
                      onChange={(e) => setTargetHeadcount(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      Expected Team Members (comma-separated)
                    </label>
                    <input
                      value={invitedMembersText}
                      onChange={(e) => setInvitedMembersText(e.target.value)}
                      placeholder="Aarav, Priya, Vikram"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <label className="col-span-2 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={isReusableTemplate}
                      onChange={(e) => setIsReusableTemplate(e.target.checked)}
                    />
                    Save as reusable template for &ldquo;Order together again&rdquo;
                  </label>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGroupLauncher(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingGroup}
                  className="rounded-xl bg-[#FF5A36] px-5 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-[#E64827] disabled:opacity-60"
                >
                  {creatingGroup ? "Creating Room..." : "Open Group Room →"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AnimatePresence>
        {customizingItem ? (
          <DishCustomizerModal
            item={customizingItem}
            onClose={() => setCustomizingItem(null)}
            onConfirm={({ selectedModifiers, quantity, notes, unitPricePaise }) => {
              addToCart({
                menuItemId: customizingItem.id,
                restaurantId: restaurant.id,
                restaurantName: restaurant.name,
                restaurantSlug: restaurant.slug,
                name: customizingItem.name,
                imageUrl: customizingItem.imageUrl,
                dietaryTag: customizingItem.dietaryTag,
                basePricePaise: customizingItem.pricePaise,
                quantity,
                selectedModifiers,
                unitPricePaise,
                notes,
              });
              setCustomizingItem(null);
            }}
          />
        ) : null}
      </AnimatePresence>
    </div>
  );
}
