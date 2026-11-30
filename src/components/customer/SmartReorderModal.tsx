"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, RefreshCw, ShoppingBag, TrendingUp, X } from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import { calculateUnitPricePaise } from "@/lib/pricing";
import type { CartItem, DietaryTag, MenuItem, Restaurant, SelectedModifier } from "@/lib/types";

interface ReorderItemCheck {
  orderItemId: string;
  menuItemId: string;
  itemName: string;
  dietaryTag: DietaryTag;
  imageUrl: string;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  notes: string;
  oldUnitPricePaise: number;
  liveUnitPricePaise: number;
  priceDiffPaise: number;
  isAvailable: boolean;
  issue: "ok" | "price_changed" | "sold_out" | "removed";
  liveItem: MenuItem | null;
}

interface SelectionState {
  skip: boolean;
  replacementItemId?: string;
}

export function SmartReorderModal({
  orderId,
  onClose,
}: {
  orderId: string | null;
  onClose: () => void;
}) {
  const { replaceCartWithItems, setIsCartOpen, showToast } = useApp();

  const [loading, setLoading] = useState(false);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [kitchenOpen, setKitchenOpen] = useState(true);
  const [orderNumber, setOrderNumber] = useState("");
  const [itemChecks, setItemChecks] = useState<ReorderItemCheck[]>([]);
  const [alternatives, setAlternatives] = useState<MenuItem[]>([]);
  const [comparableKitchens, setComparableKitchens] = useState<Restaurant[]>([]);
  const [selections, setSelections] = useState<Record<string, SelectionState>>({});

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    setLoading(true);
    fetch(`/api/orders/${orderId}/reorder-check`, { method: "POST" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setRestaurant(d.restaurant || null);
        setKitchenOpen(Boolean(d.kitchenOpen));
        setOrderNumber(d.orderNumber || "");
        setItemChecks(d.itemChecks || []);
        setAlternatives(d.availableAlternatives || []);
        setComparableKitchens(d.comparableOpenKitchens || []);

        const initSel: Record<string, SelectionState> = {};
        for (const ic of (d.itemChecks || []) as ReorderItemCheck[]) {
          initSel[ic.orderItemId] = {
            skip: !ic.isAvailable,
            replacementItemId: "",
          };
        }
        setSelections(initSel);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  const handleRebuildCart = () => {
    if (!restaurant || !kitchenOpen) return;
    const altMap = new Map(alternatives.map((a) => [a.id, a]));
    const nextCart: CartItem[] = [];

    for (const ic of itemChecks) {
      const sel = selections[ic.orderItemId] || { skip: !ic.isAvailable };
      if (sel.skip) continue;

      if (sel.replacementItemId && altMap.has(sel.replacementItemId)) {
        const rep = altMap.get(sel.replacementItemId)!;
        nextCart.push({
          cartItemId: `${rep.id}_rep_${Date.now()}`,
          menuItemId: rep.id,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          restaurantSlug: restaurant.slug,
          name: rep.name,
          imageUrl: rep.imageUrl,
          dietaryTag: rep.dietaryTag,
          basePricePaise: rep.pricePaise,
          quantity: ic.quantity,
          selectedModifiers: [],
          unitPricePaise: rep.pricePaise,
          notes: "",
        });
      } else if (ic.isAvailable) {
        const baseP = ic.liveItem?.pricePaise ?? ic.liveUnitPricePaise;
        nextCart.push({
          cartItemId: `${ic.menuItemId}_re_${Date.now()}`,
          menuItemId: ic.menuItemId,
          restaurantId: restaurant.id,
          restaurantName: restaurant.name,
          restaurantSlug: restaurant.slug,
          name: ic.itemName,
          imageUrl: ic.imageUrl,
          dietaryTag: ic.dietaryTag,
          basePricePaise: baseP,
          quantity: ic.quantity,
          selectedModifiers: ic.selectedModifiers,
          unitPricePaise: calculateUnitPricePaise(baseP, ic.selectedModifiers),
          notes: ic.notes,
        });
      }
    }

    if (nextCart.length === 0) {
      showToast("Select or replace at least one available dish to reorder.", "error");
      return;
    }

    replaceCartWithItems(nextCart);
    onClose();
    setIsCartOpen(true);
    showToast(`Rebuilt cart with live menu prices from ${restaurant.name}!`, "success");
  };

  return (
    <AnimatePresence>
      {orderId ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  Smart Reorder #{orderNumber}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Checked live prices, stock, and replacements for {restaurant?.name || "kitchen"}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              {loading ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs font-bold text-slate-500">
                  <RefreshCw className="h-4 w-4 animate-spin text-[#FF5A36]" />
                  Checking live menu availability & current pricing...
                </div>
              ) : (
                <>
                  {!kitchenOpen && restaurant ? (
                    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 dark:border-amber-800 dark:bg-amber-950/40">
                      <p className="text-xs font-black text-amber-900 dark:text-amber-200">
                        {restaurant.name} is currently closed
                      </p>
                      <p className="text-xs text-amber-800 dark:text-amber-300">
                        Next opening: <strong>{restaurant.nextOpenAt || restaurant.openingHoursText}</strong>
                      </p>
                      {comparableKitchens.length > 0 ? (
                        <div className="space-y-1.5 border-t border-amber-200/80 pt-2 dark:border-amber-800">
                          <p className="text-[11px] font-bold uppercase text-amber-900 dark:text-amber-300">
                            Order instead from comparable open kitchens:
                          </p>
                          <div className="grid gap-2">
                            {comparableKitchens.map((alt) => (
                              <Link
                                key={alt.id}
                                href={`/restaurants/${alt.slug}`}
                                onClick={onClose}
                                className="flex items-center justify-between rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                              >
                                <span>{alt.name} ({alt.area})</span>
                                <span className="text-emerald-600">{alt.avgDeliveryMins}m →</span>
                              </Link>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="space-y-3">
                    {itemChecks.map((ic) => {
                      const sel = selections[ic.orderItemId] || { skip: !ic.isAvailable };
                      return (
                        <div
                          key={ic.orderItemId}
                          className={`rounded-2xl border p-3.5 space-y-2.5 ${
                            ic.issue === "sold_out" || ic.issue === "removed"
                              ? "border-rose-200 bg-rose-50/50 dark:border-rose-900 dark:bg-rose-950/25"
                              : ic.issue === "price_changed"
                              ? "border-amber-200 bg-amber-50/50 dark:border-amber-800 dark:bg-amber-950/25"
                              : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/60"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <DietaryBadge tag={ic.dietaryTag} />
                                <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                                  {ic.quantity}× {ic.itemName}
                                </p>
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                                {ic.issue === "ok" ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                                    <CheckCircle2 className="h-3 w-3" />
                                    Same price ({formatINR(ic.liveUnitPricePaise)})
                                  </span>
                                ) : null}
                                {ic.issue === "price_changed" ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-amber-700 dark:text-amber-300">
                                    <TrendingUp className="h-3 w-3" />
                                    Price updated: <s className="opacity-60">{formatINR(ic.oldUnitPricePaise)}</s> →{" "}
                                    {formatINR(ic.liveUnitPricePaise)} ({ic.priceDiffPaise > 0 ? "+" : ""}
                                    {formatINR(ic.priceDiffPaise)})
                                  </span>
                                ) : null}
                                {ic.issue === "sold_out" || ic.issue === "removed" ? (
                                  <span className="inline-flex items-center gap-1 font-bold text-rose-600 dark:text-rose-400">
                                    <AlertTriangle className="h-3 w-3" />
                                    {ic.issue === "removed" ? "Discontinued" : "Sold Out Right Now"}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                              <input
                                type="checkbox"
                                checked={!sel.skip}
                                onChange={(e) =>
                                  setSelections((prev) => ({
                                    ...prev,
                                    [ic.orderItemId]: {
                                      ...sel,
                                      skip: !e.target.checked,
                                    },
                                  }))
                                }
                                className="h-3.5 w-3.5 accent-[#FF5A36]"
                              />
                              Include
                            </label>
                          </div>

                          {/* Allow replacing unavailable or any individual dish */}
                          {(!ic.isAvailable || sel.replacementItemId) && alternatives.length > 0 ? (
                            <div className="flex items-center gap-2 pt-1">
                              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                Replace with:
                              </span>
                              <select
                                value={sel.replacementItemId || ""}
                                onChange={(e) =>
                                  setSelections((prev) => ({
                                    ...prev,
                                    [ic.orderItemId]: {
                                      skip: e.target.value ? false : !ic.isAvailable,
                                      replacementItemId: e.target.value,
                                    },
                                  }))
                                }
                                className="flex-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                              >
                                <option value="">— Skip this item —</option>
                                {alternatives.map((alt) => (
                                  <option key={alt.id} value={alt.id}>
                                    {alt.name} ({formatINR(alt.pricePaise)})
                                  </option>
                                ))}
                              </select>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-slate-100 px-6 py-4 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={loading || !kitchenOpen}
                onClick={handleRebuildCart}
                className="inline-flex items-center gap-2 rounded-2xl bg-[#FF5A36] px-5 py-2.5 text-xs font-black text-white shadow-md hover:bg-[#E64827] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                Load Updated Cart
              </button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
