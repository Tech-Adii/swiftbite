"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Users, X } from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import { FREE_DELIVERY_THRESHOLD_PAISE } from "@/lib/pricing";

export function CartDrawer() {
  const router = useRouter();
  const {
    user,
    cart,
    cartRestaurantId,
    cartRestaurantName,
    cartRestaurantSlug,
    cartSubtotalPaise,
    isCartOpen,
    setIsCartOpen,
    setIsAuthModalOpen,
    updateCartQuantity,
    clearCart,
    showToast,
  } = useApp();

  const [creatingGroup, setCreatingGroup] = useState(false);

  const remainingForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD_PAISE - cartSubtotalPaise);

  const handleStartGroupOrder = async () => {
    if (!user) {
      setIsCartOpen(false);
      setIsAuthModalOpen(true);
      showToast("Sign in to host a Group Order", "info");
      return;
    }
    if (!cartRestaurantId) return;
    setCreatingGroup(true);
    try {
      const res = await fetch("/api/group-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: cartRestaurantId,
          splitMode: "itemized",
          initialItems: cart.map((c) => ({
            menuItemId: c.menuItemId,
            quantity: c.quantity,
            selectedModifiers: c.selectedModifiers,
            notes: c.notes,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not create group order", "error");
        return;
      }
      setIsCartOpen(false);
      showToast(`Group Order Room ${data.groupCart.code} ready!`, "success");
      router.push(`/group/${data.groupCart.code}`);
    } finally {
      setCreatingGroup(false);
    }
  };

  return (
    <AnimatePresence>
      {isCartOpen ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={() => setIsCartOpen(false)}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-sm"
        >
          <motion.div
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-slate-900"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF1ED] text-[#FF5A36] dark:bg-[#2a1714]">
                  <ShoppingBag className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Your Cart</h2>
                  {cartRestaurantName ? (
                    <Link
                      href={`/restaurants/${cartRestaurantSlug}`}
                      onClick={() => setIsCartOpen(false)}
                      className="text-xs font-semibold text-[#FF5A36] hover:underline"
                    >
                      {cartRestaurantName}
                    </Link>
                  ) : null}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {cart.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                    title="Clear cart"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 dark:bg-slate-800">
                  <ShoppingBag className="h-8 w-8" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Your cart is empty</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Explore kitchens nearby and add delicious dishes to get started.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsCartOpen(false);
                    router.push("/");
                  }}
                  className="mt-5 rounded-xl bg-[#FF5A36] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#E64827]"
                >
                  Browse Restaurants
                </button>
              </div>
            ) : (
              <>
                <div className="border-b border-slate-100 bg-emerald-50/70 px-5 py-2.5 dark:border-slate-800 dark:bg-emerald-950/40">
                  <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    {remainingForFreeDelivery === 0
                      ? "Unlocked FREE Delivery on this order!"
                      : `Add ${formatINR(remainingForFreeDelivery)} more for FREE Delivery`}
                  </p>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-emerald-200/70 dark:bg-emerald-900">
                    <motion.div
                      initial={false}
                      animate={{
                        width: `${Math.min(100, Math.round((cartSubtotalPaise / FREE_DELIVERY_THRESHOLD_PAISE) * 100))}%`,
                      }}
                      className="h-full rounded-full bg-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-5">
                  <AnimatePresence initial={false}>
                    {cart.map((item) => (
                      <motion.div
                        layout
                        key={item.cartItemId}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: 24 }}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-800/70"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <DietaryBadge tag={item.dietaryTag} />
                            <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                              {item.name}
                            </h4>
                          </div>
                          {item.selectedModifiers.length > 0 ? (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {item.selectedModifiers.map((m) => m.optionName).join(" • ")}
                            </p>
                          ) : null}
                          {item.notes ? (
                            <p className="mt-1 text-[11px] italic text-slate-500 dark:text-slate-400">
                              &ldquo;{item.notes}&rdquo;
                            </p>
                          ) : null}
                          <p className="mt-1.5 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                            {formatINR(item.unitPricePaise * item.quantity)}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2 py-1 shadow-2xs dark:border-slate-700 dark:bg-slate-900">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(item.cartItemId, -1)}
                            className="rounded p-1 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            aria-label={`Decrease quantity of ${item.name}`}
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[18px] text-center font-mono text-xs font-bold text-slate-900 dark:text-white">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(item.cartItemId, 1)}
                            className="rounded p-1 text-[#FF5A36] hover:bg-[#FFF1ED] dark:hover:bg-slate-800"
                            aria-label={`Increase quantity of ${item.name}`}
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>

                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3.5 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <Users className="h-4 w-4 text-[#FF5A36]" />
                        <div>
                          <p className="text-xs font-bold text-slate-900 dark:text-white">Ordering with friends?</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            Convert to a collaborative Group Cart
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={creatingGroup}
                        onClick={() => void handleStartGroupOrder()}
                        className="shrink-0 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {creatingGroup ? "Creating..." : "Split & Invite"}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-3 flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-600 dark:text-slate-400">Item Subtotal</span>
                    <span className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {formatINR(cartSubtotalPaise)}
                    </span>
                  </div>
                  <motion.button
                    whileTap={{ scale: 0.98 }}
                    type="button"
                    onClick={() => {
                      setIsCartOpen(false);
                      router.push("/checkout");
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] py-3.5 text-sm font-bold text-white shadow-md shadow-[#FF5A36]/25 transition hover:bg-[#E64827]"
                  >
                    <span>Proceed to Checkout</span>
                    <ArrowRight className="h-4 w-4" />
                  </motion.button>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
