"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ChefHat,
  Clock,
  Flame,
  Info,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import { t } from "@/lib/i18n";
import { calculateUnitPricePaise, estimateAllInDishTotalPaise } from "@/lib/pricing";
import type { MenuItem, Restaurant, SelectedModifier } from "@/lib/types";

export function DishDetailView({
  dish,
  restaurant,
  comparableKitchens,
}: {
  dish: MenuItem;
  restaurant: Restaurant;
  comparableKitchens: Restaurant[];
}) {
  const { addToCart, locale, showToast, setIsCartOpen } = useApp();

  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedModifier[]>>(() => {
    const init: Record<string, SelectedModifier[]> = {};
    for (const grp of dish.modifierGroups) {
      if (grp.required && grp.options.length > 0) {
        const first = grp.options[0];
        init[grp.id] = [
          {
            groupId: grp.id,
            groupTitle: grp.title,
            optionId: first.id,
            optionName: first.name,
            pricePaise: first.pricePaise,
          },
        ];
      } else {
        init[grp.id] = [];
      }
    }
    return init;
  });
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [copied, setCopied] = useState(false);

  const selectedModifiers = useMemo(() => Object.values(selectedMap).flat(), [selectedMap]);
  const unitPricePaise = useMemo(
    () => calculateUnitPricePaise(dish.pricePaise, selectedModifiers),
    [dish.pricePaise, selectedModifiers]
  );
  const estAllIn = useMemo(
    () => estimateAllInDishTotalPaise(unitPricePaise, restaurant.deliveryFeePaise),
    [unitPricePaise, restaurant.deliveryFeePaise]
  );

  const hasReliableMetadata = Boolean(
    dish.portionSize?.trim() || dish.ingredients?.trim() || (dish.allergens && dish.allergens.length > 0)
  );

  const handleToggleOption = (
    groupId: string,
    groupTitle: string,
    maxSelect: number,
    opt: { id: string; name: string; pricePaise: number }
  ) => {
    setSelectedMap((prev) => {
      const current = prev[groupId] || [];
      const exists = current.some((m) => m.optionId === opt.id);
      if (maxSelect === 1) {
        return {
          ...prev,
          [groupId]: [
            { groupId, groupTitle, optionId: opt.id, optionName: opt.name, pricePaise: opt.pricePaise },
          ],
        };
      }
      if (exists) {
        return { ...prev, [groupId]: current.filter((m) => m.optionId !== opt.id) };
      }
      if (current.length >= maxSelect) return prev;
      return {
        ...prev,
        [groupId]: [
          ...current,
          { groupId, groupTitle, optionId: opt.id, optionName: opt.name, pricePaise: opt.pricePaise },
        ],
      };
    });
  };

  const handleCopyShareLink = () => {
    const url = typeof window !== "undefined" ? window.location.href : `/dishes/${dish.id}`;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    showToast(`Copied link to ${dish.name}! Share with friends.`, "success");
    setTimeout(() => setCopied(false), 1800);
  };

  const handleAdd = () => {
    if (!restaurant.isOpen) {
      showToast(`${restaurant.name} is currently closed.`, "error");
      return;
    }
    if (!dish.isAvailable) {
      showToast(`${dish.name} is sold out right now.`, "error");
      return;
    }
    addToCart({
      menuItemId: dish.id,
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      restaurantSlug: restaurant.slug,
      name: dish.name,
      imageUrl: dish.imageUrl,
      dietaryTag: dish.dietaryTag,
      basePricePaise: dish.pricePaise,
      quantity,
      selectedModifiers,
      unitPricePaise,
      notes,
    });
    setIsCartOpen(true);
  };

  const spiceLabel = dish.spiceLevel >= 3 ? "Fiery Spicy" : dish.spiceLevel === 2 ? "Medium Spice" : dish.spiceLevel === 1 ? "Mild Spice" : "No Heat";

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/restaurants/${restaurant.slug}`}
          className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-600 hover:text-[#FF5A36] dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to {restaurant.name}
        </Link>

        <button
          type="button"
          onClick={handleCopyShareLink}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-bold text-slate-700 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Share2 className="h-3.5 w-3.5" />}
          {copied ? "Link Copied!" : "Share Dish Link"}
        </button>
      </div>

      {/* Closed Kitchen Explanation + Open Alternatives */}
      {!restaurant.isOpen ? (
        <div className="rounded-3xl border border-amber-300 bg-amber-50 p-5 space-y-3 dark:border-amber-800 dark:bg-amber-950/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-black text-amber-950 dark:text-amber-200">
                {restaurant.name} is {t(locale, "closedNow")}
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                {t(locale, "reopensAt")}:{" "}
                <strong>{restaurant.nextOpenAt || restaurant.openingHoursText || "Later today"}</strong>
              </p>
            </div>
            <span className="rounded-full bg-white px-3 py-1 font-mono text-xs font-bold text-amber-900 dark:bg-slate-900 dark:text-amber-200">
              Hours: {restaurant.openingHoursText}
            </span>
          </div>
          {comparableKitchens.length > 0 ? (
            <div className="space-y-2 border-t border-amber-200/80 pt-3 dark:border-amber-800/60">
              <p className="text-xs font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-300">
                {t(locale, "comparableOpenNow")}
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {comparableKitchens.map((alt) => (
                  <Link
                    key={alt.id}
                    href={`/restaurants/${alt.slug}`}
                    className="flex items-center gap-2.5 rounded-2xl border border-amber-200 bg-white p-2.5 text-xs transition hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900"
                  >
                    <img src={alt.coverImage} alt={alt.name} className="h-10 w-10 rounded-xl object-cover" />
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-900 dark:text-white">{alt.name}</p>
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                        Open • {alt.avgDeliveryMins + alt.busyExtraMins}m • {alt.rating.toFixed(1)}★
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-6 overflow-hidden rounded-3xl border border-slate-200 bg-white p-6 shadow-xs lg:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
        {/* Left: Dish Photo & Reliable Kitchen Disclosures */}
        <div className="space-y-4 lg:col-span-5">
          <div className="relative h-64 overflow-hidden rounded-2xl bg-slate-100 sm:h-80 dark:bg-slate-800">
            <img src={dish.imageUrl} alt={dish.name} className="h-full w-full object-cover" />
            {dish.isBestseller ? (
              <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-amber-400 px-3 py-1 text-xs font-black text-slate-950 shadow">
                <Sparkles className="h-3.5 w-3.5" />
                Bestseller
              </span>
            ) : null}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-slate-800 dark:bg-slate-800/60">
            <h3 className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <Utensils className="h-3.5 w-3.5 text-[#FF5A36]" />
              Reliable Kitchen Specs
            </h3>

            <div className="flex flex-wrap gap-2 text-xs">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200">
                <Flame className="h-3.5 w-3.5 text-rose-500" />
                {spiceLabel}
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-slate-700 shadow-2xs dark:bg-slate-900 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5 text-[#FF5A36]" />
                {dish.prepMins}m prep • {dish.calories} kcal
              </span>
            </div>

            {hasReliableMetadata ? (
              <div className="space-y-2 border-t border-slate-200/80 pt-2.5 text-xs dark:border-slate-700">
                {dish.portionSize ? (
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="font-bold">Portion Size:</span> {dish.portionSize}
                  </p>
                ) : null}
                {dish.ingredients ? (
                  <p className="text-slate-600 dark:text-slate-300">
                    <span className="font-bold text-slate-800 dark:text-white">Ingredients:</span> {dish.ingredients}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-bold text-slate-800 dark:text-white">Allergens:</span>
                  {dish.allergens && dish.allergens.length > 0 ? (
                    dish.allergens.map((alg) => (
                      <span
                        key={alg}
                        className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                      >
                        <AlertTriangle className="h-3 w-3" />
                        {alg}
                      </span>
                    ))
                  ) : (
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      No major declared allergens
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{t(locale, "detailsMissing")}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right: Price, Customizations & Add to Cart */}
        <div className="flex flex-col justify-between space-y-5 lg:col-span-7">
          <div className="space-y-4">
            <div>
              <div className="flex items-center gap-2">
                <DietaryBadge tag={dish.dietaryTag} size="md" />
                <Link
                  href={`/restaurants/${restaurant.slug}`}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#FF5A36] hover:underline"
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  {restaurant.name} ({restaurant.area})
                </Link>
              </div>
              <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl dark:text-white">
                {dish.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-baseline gap-3">
                <span className="font-mono text-2xl font-black text-slate-900 dark:text-white">
                  {formatINR(unitPricePaise)}
                </span>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  Est. {formatINR(estAllIn)} single-meal total incl. fees & GST
                </span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {dish.description}
              </p>
            </div>

            {/* Modifier Groups */}
            {dish.modifierGroups.length > 0 ? (
              <div className="space-y-4">
                {dish.modifierGroups.map((grp) => {
                  const chosen = selectedMap[grp.id] || [];
                  return (
                    <div
                      key={grp.id}
                      className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                    >
                      <div className="mb-2.5 flex items-center justify-between">
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">{grp.title}</h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {grp.required ? "Required • Pick 1" : `Optional • Up to ${grp.maxSelect}`}
                          </p>
                        </div>
                        {grp.required ? (
                          <span className="rounded-full bg-[#FFF1ED] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#FF5A36] dark:bg-[#2a1714]">
                            Required
                          </span>
                        ) : null}
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {grp.options.map((opt) => {
                          const isChecked = chosen.some((c) => c.optionId === opt.id);
                          return (
                            <label
                              key={opt.id}
                              className={`flex cursor-pointer items-center justify-between rounded-xl border px-3 py-2.5 text-xs transition ${
                                isChecked
                                  ? "border-[#FF5A36] bg-[#FFF1ED]/60 font-bold text-slate-900 dark:bg-[#2a1714] dark:text-white"
                                  : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                              }`}
                            >
                              <div className="flex items-center gap-2">
                                <input
                                  type={grp.maxSelect === 1 ? "radio" : "checkbox"}
                                  name={grp.id}
                                  checked={isChecked}
                                  onChange={() =>
                                    handleToggleOption(grp.id, grp.title, grp.maxSelect, opt)
                                  }
                                  className="h-4 w-4 accent-[#FF5A36]"
                                />
                                <span>{opt.name}</span>
                              </div>
                              <span className="font-mono font-semibold">
                                {opt.pricePaise > 0 ? `+${formatINR(opt.pricePaise)}` : "Included"}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Special Cooking Instructions (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., Less spice, extra raita cup, avoid onion..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="rounded p-1 text-slate-600 hover:bg-white dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="min-w-[20px] text-center font-mono text-sm font-black text-slate-900 dark:text-white">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="rounded p-1 text-[#FF5A36] hover:bg-white dark:hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!dish.isAvailable || !restaurant.isOpen}
              onClick={handleAdd}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] px-6 py-3.5 text-sm font-black text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E64827] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ShoppingBag className="h-4 w-4" />
              <span>
                {!dish.isAvailable
                  ? "Currently Sold Out"
                  : !restaurant.isOpen
                  ? `Kitchen Closed (${restaurant.nextOpenAt || "Closed"})`
                  : `Add to Cart • ${formatINR(unitPricePaise * quantity)}`}
              </span>
            </button>

            {restaurant.supportsPickup && !restaurant.isOpen ? (
              <Link
                href={`/restaurants/${restaurant.slug}`}
                className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 px-4 py-3.5 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <Store className="h-4 w-4" />
                Visit Kitchen
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
