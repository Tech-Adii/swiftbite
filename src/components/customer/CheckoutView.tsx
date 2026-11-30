"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import confetti from "canvas-confetti";
import { motion } from "framer-motion";
import {
  AlertCircle,
  Banknote,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Info,
  MapPin,
  Navigation,
  Plus,
  ShieldCheck,
  Store,
  Tag,
  Truck,
  Wallet,
  Zap,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { LiveRouteMap } from "@/components/maps/LiveRouteMap";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import { t } from "@/lib/i18n";
import { computeOrderQuote } from "@/lib/pricing";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay-client";
import type { FulfillmentType, GroupCart, PaymentMethod, PromoCode, Restaurant } from "@/lib/types";

const TIME_SLOTS = [
  "Today, 1:00 PM – 1:30 PM",
  "Today, 7:30 PM – 8:00 PM",
  "Today, 9:00 PM – 9:30 PM",
  "Tomorrow, 12:30 PM – 1:00 PM",
];

function fireOrderConfetti() {
  try {
    void confetti({
      particleCount: 70,
      spread: 65,
      origin: { y: 0.65 },
      colors: ["#FF5A36", "#10B981", "#F59E0B", "#2B84EA"],
    });
  } catch {
    // ignore headless canvas restrictions
  }
}

export function CheckoutView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const groupCode = searchParams.get("group");

  const {
    user,
    locale,
    confirmedPin,
    deliveryZones,
    setIsDoorMapOpen,
    addresses,
    selectedAddress,
    setSelectedAddressId,
    cart,
    clearCart,
    razorpayInfo,
    refreshSession,
    setIsAuthModalOpen,
    showToast,
  } = useApp();

  const [groupCart, setGroupCart] = useState<GroupCart | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [appliedPromo, setAppliedPromo] = useState<PromoCode | null>(null);
  const [promoInput, setPromoInput] = useState("");
  const [promoMsg, setPromoMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("delivery");
  const [tipRupees, setTipRupees] = useState(20);
  const [useWallet, setUseWallet] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [deliveryMode, setDeliveryMode] = useState<"express" | "scheduled">("express");
  const [scheduledSlot, setScheduledSlot] = useState(TIME_SLOTS[0]);
  const [instructions, setInstructions] = useState("");

  const [roadRoute, setRoadRoute] = useState<{
    distanceKm: number;
    durationMins: number;
    source: string;
  } | null>(null);

  const [addingAddress, setAddingAddress] = useState(false);
  const [newLabel, setNewLabel] = useState("Home");
  const [newLine1, setNewLine1] = useState("");
  const [newGateName, setNewGateName] = useState("");
  const [newCity, setNewCity] = useState("Bengaluru");
  const [newPincode, setNewPincode] = useState("560038");

  const [placing, setPlacing] = useState(false);
  const [pendingRetryOrderId, setPendingRetryOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (razorpayInfo.configured) {
      setPaymentMethod("razorpay");
    } else if (paymentMethod === "razorpay") {
      setPaymentMethod("cod");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [razorpayInfo.configured]);

  const activeItems = useMemo(() => {
    if (groupCart) {
      return groupCart.items.map((g) => ({
        menuItemId: g.menuItemId,
        name: g.itemName,
        dietaryTag: g.dietaryTag,
        quantity: g.quantity,
        unitPricePaise: g.unitPricePaise,
        selectedModifiers: g.selectedModifiers,
        notes: g.notes,
        participantName: g.participantName,
      }));
    }
    return cart.map((c) => ({
      menuItemId: c.menuItemId,
      name: c.name,
      dietaryTag: c.dietaryTag,
      quantity: c.quantity,
      unitPricePaise: c.unitPricePaise,
      selectedModifiers: c.selectedModifiers,
      notes: c.notes,
      participantName: null as string | null,
    }));
  }, [groupCart, cart]);

  const targetRestaurantSlug = groupCart?.restaurantSlug || cart[0]?.restaurantSlug || cart[0]?.restaurantId;

  useEffect(() => {
    if (groupCode) {
      fetch(`/api/group-carts/${groupCode}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.groupCart) setGroupCart(data.groupCart);
          if (data?.restaurant) setRestaurant(data.restaurant);
        })
        .catch(() => {});
    }
  }, [groupCode]);

  useEffect(() => {
    if (!targetRestaurantSlug || groupCode) return;
    fetch(`/api/restaurants/${targetRestaurantSlug}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.restaurant) setRestaurant(data.restaurant);
        if (data?.promos) setPromos(data.promos);
      })
      .catch(() => {});
  }, [targetRestaurantSlug, groupCode]);

  useEffect(() => {
    fetch("/api/promos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.promos) setPromos(data.promos);
      })
      .catch(() => {});
  }, []);

  const zone = restaurant ? deliveryZones[restaurant.id] : undefined;

  // Auto-suggest pickup if user's confirmed pin is outside delivery zone
  useEffect(() => {
    if (zone && !zone.deliverable && restaurant?.supportsPickup) {
      setFulfillmentType("pickup");
    }
  }, [zone, restaurant?.supportsPickup]);

  // If restaurant pauses scheduled slots in busy mode, reset to express
  useEffect(() => {
    if (restaurant && !restaurant.scheduledSlotsEnabled && deliveryMode === "scheduled") {
      setDeliveryMode("express");
    }
  }, [restaurant, deliveryMode]);

  const dropLat = confirmedPin?.lat || selectedAddress?.lat || 12.9718;
  const dropLng = confirmedPin?.lng || selectedAddress?.lng || 77.6412;

  useEffect(() => {
    if (!restaurant) return;
    fetch(
      `/api/geo?action=route&kLat=${restaurant.lat}&kLng=${restaurant.lng}&dLat=${dropLat}&dLng=${dropLng}`,
      { cache: "no-store" }
    )
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.route) setRoadRoute(d.route);
      })
      .catch(() => {});
  }, [restaurant, dropLat, dropLng]);

  const quote = useMemo(() => {
    if (activeItems.length === 0) return null;
    const effectiveRest =
      restaurant ||
      (cart[0]
        ? { id: cart[0].restaurantId, deliveryFeePaise: 3500, isPureVeg: false }
        : null);
    if (!effectiveRest) return null;
    return computeOrderQuote({
      items: activeItems,
      restaurant: effectiveRest,
      promo: appliedPromo,
      tipPaise: tipRupees * 100,
      useWallet,
      walletBalancePaise: user?.walletBalancePaise || 0,
      fulfillmentType,
    });
  }, [restaurant, cart, activeItems, appliedPromo, tipRupees, useWallet, user?.walletBalancePaise, fulfillmentType]);

  const handleApplyPromo = async (codeOverride?: string) => {
    const code = (codeOverride ?? promoInput).trim().toUpperCase();
    if (!code || !restaurant || !quote) return;
    setPromoInput(code);

    const res = await fetch("/api/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        subtotalPaise: quote.subtotalPaise,
        restaurantId: restaurant.id,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.valid) {
      setAppliedPromo(null);
      setPromoMsg({ text: data.reason || "Invalid coupon", ok: false });
      return;
    }
    setAppliedPromo(data.promo);
    setPromoMsg({
      text: data.freeDelivery
        ? `${code} applied! Free delivery unlocked.`
        : `${code} applied! Saving ${formatINR(data.discountPaise)}.`,
      ok: true,
    });
  };

  const handleSaveNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }
    const res = await fetch("/api/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: newLabel,
        line1: newLine1,
        city: newCity,
        pincode: newPincode,
        lat: confirmedPin?.lat,
        lng: confirmedPin?.lng,
        gateName: newGateName || confirmedPin?.gateName,
        deliveryNote: confirmedPin?.landmark,
        pinConfirmed: Boolean(confirmedPin),
        isDefault: true,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      await refreshSession();
      setSelectedAddressId(data.address.id);
      setAddingAddress(false);
      setNewLine1("");
      setNewGateName("");
      showToast("Saved new delivery address with pin", "success");
    } else {
      showToast(data.error || "Could not save address", "error");
    }
  };

  const verifyRazorpayAndRedirect = async (
    orderId: string,
    response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }
  ) => {
    const res = await fetch("/api/payments/razorpay/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId,
        ...response,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.verified) {
      showToast(data.error || "Payment verification failed", "error");
      return;
    }
    if (!groupCode) clearCart();
    await refreshSession();
    fireOrderConfetti();
    showToast("Payment verified! Order sent to kitchen.", "success");
    router.push(`/orders/${orderId}`);
  };

  const launchRazorpayFlow = async (
    orderId: string,
    orderNumber: string,
    rzOrder: {
      razorpayOrderId: string;
      amountPaise: number;
      keyId: string;
    }
  ) => {
    const loaded = await loadRazorpayCheckoutScript();
    if (!loaded) {
      showToast("Could not load Razorpay Checkout SDK. Check network.", "error");
      return;
    }
    const RazorpayCtor = (
      window as unknown as {
        Razorpay: new (opts: Record<string, unknown>) => {
          open: () => void;
          on: (evt: string, cb: (res: unknown) => void) => void;
        };
      }
    ).Razorpay;

    const rzp = new RazorpayCtor({
      key: rzOrder.keyId,
      amount: rzOrder.amountPaise,
      currency: "INR",
      name: "SwiftBite Delivery",
      description: `Order #${orderNumber}`,
      order_id: rzOrder.razorpayOrderId,
      prefill: {
        name: user?.name || "",
        email: user?.email || "",
        contact: user?.phone || "",
      },
      theme: { color: "#FF5A36" },
      handler: async (resp: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        await verifyRazorpayAndRedirect(orderId, resp);
      },
      modal: {
        ondismiss: () => {
          setPendingRetryOrderId(orderId);
          showToast("Payment window closed — you can retry anytime.", "info");
        },
      },
    });
    rzp.on("payment.failed", async () => {
      await fetch("/api/payments/razorpay/fail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      setPendingRetryOrderId(orderId);
      showToast("Payment failed. Retry below or switch to COD.", "error");
    });
    rzp.open();
  };

  const logCheckoutFailure = (reason: string) => {
    void fetch("/api/analytics", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        eventType: "checkout_failure",
        restaurantId: restaurant?.id,
        meta: { reason, fulfillmentType },
      }),
    }).catch(() => {});
  };

  const handlePlaceOrder = async () => {
    if (!user) {
      setIsAuthModalOpen(true);
      showToast("Please sign in to place your order", "info");
      return;
    }
    if (!restaurant || activeItems.length === 0) return;

    if (paymentMethod === "razorpay" && (quote?.payablePaise || 0) > 0 && !razorpayInfo.configured) {
      logCheckoutFailure("Razorpay keys missing");
      showToast("Configure Razorpay keys in razorpay-keys.json or pay with Cash/UPI.", "error");
      return;
    }

    const fallbackPinAddr = confirmedPin.confirmed
      ? {
          label: confirmedPin.area || "Pinned Door",
          line1: confirmedPin.line1,
          city: "Bengaluru",
          pincode: confirmedPin.pincode || "560038",
          lat: confirmedPin.lat,
          lng: confirmedPin.lng,
          gateName: confirmedPin.gateName,
          pinConfirmed: true,
        }
      : null;

    const baseAddr =
      selectedAddress ||
      (newLine1 ? { line1: newLine1, city: newCity, pincode: newPincode, gateName: newGateName } : null) ||
      fallbackPinAddr ||
      (fulfillmentType === "pickup"
        ? { label: "Self Pickup", line1: restaurant.address, city: "Bengaluru", pincode: "560038", lat: restaurant.lat, lng: restaurant.lng }
        : null);

    if (!baseAddr) {
      setAddingAddress(true);
      logCheckoutFailure("Missing delivery address");
      showToast("Please select or confirm a doorstep pin / delivery address", "error");
      return;
    }

    const enrichedAddr = {
      ...baseAddr,
      lat: baseAddr.lat ?? confirmedPin.lat,
      lng: baseAddr.lng ?? confirmedPin.lng,
      gateName: baseAddr.gateName || confirmedPin.gateName,
      pinConfirmed: Boolean(confirmedPin.confirmed || ("pinConfirmed" in baseAddr && baseAddr.pinConfirmed)),
    };

    setPlacing(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantId: restaurant.id,
          groupCartId: groupCart?.id || null,
          fulfillmentType,
          items: activeItems.map((i) => ({
            menuItemId: i.menuItemId,
            quantity: i.quantity,
            selectedModifiers: i.selectedModifiers,
            notes: i.notes,
          })),
          promoCode: appliedPromo?.code || null,
          tipPaise: fulfillmentType === "pickup" ? 0 : tipRupees * 100,
          useWallet,
          paymentMethod,
          deliveryAddress: enrichedAddr,
          deliveryInstructions: instructions || (confirmedPin?.landmark ? `Landmark: ${confirmedPin.landmark}` : ""),
          scheduledFor: fulfillmentType === "delivery" && deliveryMode === "scheduled" ? scheduledSlot : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        logCheckoutFailure(data.error || "API order rejection");
        showToast(data.error || "Could not place order", "error");
        return;
      }

      if (data.razorpayOrder) {
        setPendingRetryOrderId(data.order.id);
        await launchRazorpayFlow(data.order.id, data.order.orderNumber, data.razorpayOrder);
        return;
      }

      if (!groupCode) clearCart();
      await refreshSession();
      fireOrderConfetti();
      showToast(
        fulfillmentType === "pickup"
          ? `Pickup Order #${data.order.orderNumber} placed! Code: ${data.order.pickupCode}`
          : `Order #${data.order.orderNumber} placed!`,
        "success"
      );
      router.push(`/orders/${data.order.id}`);
    } finally {
      setPlacing(false);
    }
  };

  const handleRetryRazorpay = async () => {
    if (!pendingRetryOrderId) return;
    setPlacing(true);
    try {
      const res = await fetch("/api/payments/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: pendingRetryOrderId }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Retry failed", "error");
        return;
      }
      await launchRazorpayFlow(pendingRetryOrderId, "Retry", data.razorpayOrder);
    } finally {
      setPlacing(false);
    }
  };

  if (activeItems.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Your cart is empty</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
          Add dishes from a restaurant before heading to checkout.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-2xl bg-[#FF5A36] px-6 py-3 text-sm font-bold text-white hover:bg-[#E64827]"
        >
          Discover Restaurants
        </Link>
      </div>
    );
  }

  const effectiveEtaMins = (restaurant?.avgDeliveryMins || 28) + (restaurant?.busyExtraMins || 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-6xl px-4 py-6 sm:px-6"
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {groupCart ? `Group Checkout • ${groupCart.code}` : t(locale, "secureCheckout")}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Ordering from{" "}
            <span className="font-bold text-slate-800 dark:text-slate-200">
              {restaurant?.name || groupCart?.restaurantName || cart[0]?.restaurantName}
            </span>
            {roadRoute ? ` • ~${roadRoute.distanceKm} km (${roadRoute.durationMins} min drive)` : ""}
          </p>
        </div>

        <div
          className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${
            razorpayInfo.configured
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300"
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>
            {razorpayInfo.configured
              ? `Razorpay Ready (${razorpayInfo.source})`
              : "Online Payment Gateway Pending Setup"}
          </span>
        </div>
      </div>

      {pendingRetryOrderId ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/40">
          <div className="flex items-center gap-3 text-sm text-amber-900 dark:text-amber-200">
            <AlertCircle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-bold">Payment not completed yet</p>
              <p className="text-xs">Your order is saved safely — retry Razorpay Checkout anytime.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleRetryRazorpay()}
            className="rounded-xl bg-[#2B84EA] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E6FCC]"
          >
            Retry Razorpay Payment
          </button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column */}
        <div className="space-y-5 lg:col-span-7">
          {!user ? (
            <div className="flex items-center justify-between rounded-2xl border border-[#FF5A36]/30 bg-[#FFF1ED] p-4 dark:bg-[#2a1714]">
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">Sign in to complete checkout</p>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  Continue quickly via Email OTP, Password, or Google Sign-In.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="shrink-0 rounded-xl bg-[#FF5A36] px-4 py-2 text-xs font-bold text-white"
              >
                {t(locale, "signIn")}
              </button>
            </div>
          ) : null}

          {/* Fulfillment Method Selector: Delivery vs Self Pickup */}
          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              {t(locale, "fulfillmentMode")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setFulfillmentType("delivery")}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                  fulfillmentType === "delivery"
                    ? "border-[#FF5A36] bg-[#FFF1ED]/60 ring-2 ring-[#FF5A36]/20 dark:bg-[#2a1714]"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <Truck className="mt-0.5 h-5 w-5 shrink-0 text-[#FF5A36]" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {t(locale, "homeDelivery")}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ~{effectiveEtaMins} mins • Gate & landmark verified
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={restaurant ? !restaurant.supportsPickup : false}
                onClick={() => setFulfillmentType("pickup")}
                className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition disabled:opacity-50 ${
                  fulfillmentType === "pickup"
                    ? "border-emerald-600 bg-emerald-50/70 ring-2 ring-emerald-500/20 dark:bg-emerald-950/30"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <Store className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {t(locale, "selfPickup")}
                  </p>
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                    Zero delivery fee • Collection code & entrance pin
                  </p>
                </div>
              </button>
            </div>

            {fulfillmentType === "delivery" && zone && !zone.deliverable ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                <span>
                  Your confirmed pin is <strong>{zone.distanceKm} km</strong> away (kitchen max {zone.deliveryRadiusKm} km).
                </span>
                <div className="flex gap-2">
                  {restaurant?.supportsPickup ? (
                    <button
                      type="button"
                      onClick={() => setFulfillmentType("pickup")}
                      className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"
                    >
                      Switch to Self Pickup
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => setIsDoorMapOpen(true)}
                    className="rounded-lg bg-white px-3 py-1 font-bold text-slate-900 shadow-2xs"
                  >
                    Move Pin
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {/* Section 1: Doorstep Pin & Address OR Pickup Counter & Entrance Map */}
          {fulfillmentType === "pickup" && restaurant ? (
            <section className="space-y-3 rounded-3xl border border-emerald-200 bg-white p-5 dark:border-emerald-900/40 dark:bg-slate-900">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <Store className="h-4 w-4 text-emerald-600" />
                  {t(locale, "pickupCounter")}
                </h2>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  Ready in ~{Math.max(12, Math.round(effectiveEtaMins * 0.65))} mins
                </span>
              </div>
              <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                {restaurant.name} — {restaurant.address}
              </p>
              <p className="rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <span className="font-bold">Entrance / Counter Instructions:</span>{" "}
                {restaurant.pickupInstructions || "Collect directly at takeaway counter inside main entrance."}
              </p>
              <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700">
                <LiveRouteMap
                  kitchenLat={restaurant.lat}
                  kitchenLng={restaurant.lng}
                  kitchenLabel={`${restaurant.name} Pickup Counter`}
                  dropLat={dropLat}
                  dropLng={dropLng}
                  dropLabel={confirmedPin.area || confirmedPin.line1 || "Your Location"}
                  showRider={false}
                  heightClass="h-48"
                />
              </div>
            </section>
          ) : (
            <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <MapPin className="h-4 w-4 text-[#FF5A36]" />
                  {t(locale, "deliveryAddress")}
                </h2>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIsDoorMapOpen(true)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    Adjust Door Pin
                  </button>
                  {user ? (
                    <button
                      type="button"
                      onClick={() => setAddingAddress((v) => !v)}
                      className="flex items-center gap-1 text-xs font-bold text-[#FF5A36] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add New Address
                    </button>
                  ) : null}
                </div>
              </div>

              {confirmedPin.confirmed ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <div>
                    <p className="font-extrabold text-emerald-900 dark:text-emerald-200">
                      Pinned Gate: {confirmedPin.area}
                      {confirmedPin.gateName ? ` • ${confirmedPin.gateName}` : ""}
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
                      {confirmedPin.line1}
                      {confirmedPin.landmark ? ` (Landmark: ${confirmedPin.landmark})` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                    {confirmedPin.lat.toFixed(4)}, {confirmedPin.lng.toFixed(4)}
                  </span>
                </div>
              ) : null}

              {addresses.length > 0 ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {addresses.map((addr) => {
                    const selected = selectedAddress?.id === addr.id;
                    return (
                      <button
                        key={addr.id}
                        type="button"
                        onClick={() => setSelectedAddressId(addr.id)}
                        className={`rounded-2xl border p-3.5 text-left transition ${
                          selected
                            ? "border-[#FF5A36] bg-[#FFF1ED]/50 ring-2 ring-[#FF5A36]/15 dark:bg-[#2a1714]"
                            : "border-slate-200 hover:border-slate-300 dark:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold uppercase text-slate-900 dark:text-white">
                            {addr.label}
                          </span>
                          {selected ? <CheckCircle2 className="h-4 w-4 text-[#FF5A36]" /> : null}
                        </div>
                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">{addr.line1}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {addr.city} — {addr.pincode}
                          {addr.gateName ? ` • Gate: ${addr.gateName}` : ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {addingAddress ? (
                <form
                  onSubmit={handleSaveNewAddress}
                  className="grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-3 dark:bg-slate-800"
                >
                  <input
                    type="text"
                    required
                    placeholder="Label (Home/Work)"
                    value={newLabel}
                    onChange={(e) => setNewLabel(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Street, Flat / Building"
                    value={newLine1}
                    onChange={(e) => setNewLine1(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] sm:col-span-2 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    placeholder="Apartment Gate / Tower"
                    value={newGateName}
                    onChange={(e) => setNewGateName(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="City"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    placeholder="Pincode"
                    value={newPincode}
                    onChange={(e) => setNewPincode(e.target.value)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-[#FF5A36] sm:col-span-3"
                  >
                    Save Address & Link Door Pin
                  </button>
                </form>
              ) : null}
            </section>
          )}

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <CalendarClock className="h-4 w-4 text-[#FF5A36]" />
              2. {fulfillmentType === "pickup" ? "Pickup Timing & Notes" : "Delivery Timing & Gate Instructions"}
            </h2>

            {fulfillmentType === "delivery" ? (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryMode("express")}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition ${
                      deliveryMode === "express"
                        ? "border-[#FF5A36] bg-[#FFF1ED]/50 dark:bg-[#2a1714]"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    }`}
                  >
                    <Zap className="h-5 w-5 text-[#FF5A36]" />
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">Express Delivery</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Arrives in ~{effectiveEtaMins} mins
                        {restaurant?.busyExtraMins ? ` (+${restaurant.busyExtraMins}m busy)` : ""}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={restaurant ? !restaurant.scheduledSlotsEnabled : false}
                    onClick={() => setDeliveryMode("scheduled")}
                    className={`flex items-center gap-3 rounded-2xl border p-3.5 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${
                      deliveryMode === "scheduled"
                        ? "border-[#FF5A36] bg-[#FFF1ED]/50 dark:bg-[#2a1714]"
                        : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                    }`}
                  >
                    <CalendarClock className="h-5 w-5 text-slate-700 dark:text-slate-300" />
                    <div>
                      <p className="text-xs font-extrabold text-slate-900 dark:text-white">Schedule For Later</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {restaurant && !restaurant.scheduledSlotsEnabled
                          ? "Paused during kitchen busy mode"
                          : "Pick a 30-minute window"}
                      </p>
                    </div>
                  </button>
                </div>

                {deliveryMode === "scheduled" ? (
                  <select
                    value={scheduledSlot}
                    onChange={(e) => setScheduledSlot(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot}>{slot}</option>
                    ))}
                  </select>
                ) : null}
              </>
            ) : null}

            <input
              type="text"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder={
                fulfillmentType === "pickup"
                  ? "Packing note (e.g., extra cutlery, no plastic bag)..."
                  : "Gate / rider instructions (e.g., Call at Gate 2, leave at lobby desk)..."
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </section>

          <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <CreditCard className="h-4 w-4 text-[#FF5A36]" />
              {t(locale, "paymentMethod")}
            </h2>

            {user && user.walletBalancePaise > 0 ? (
              <label className="flex cursor-pointer items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-800 dark:bg-emerald-950/40">
                <div className="flex items-center gap-3">
                  <Wallet className="h-5 w-5 text-emerald-700 dark:text-emerald-400" />
                  <div>
                    <p className="text-xs font-extrabold text-emerald-950 dark:text-emerald-200">
                      Use SwiftWallet Balance ({formatINR(user.walletBalancePaise)})
                    </p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                      Apply wallet balance first, pay remaining via Razorpay or COD
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={useWallet}
                  onChange={(e) => setUseWallet(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
              </label>
            ) : null}

            <div className="space-y-2.5">
              <label
                className={`flex items-start justify-between gap-3 rounded-2xl border p-4 transition ${
                  !razorpayInfo.configured
                    ? "cursor-not-allowed border-slate-200 bg-slate-50/70 opacity-75 dark:border-slate-800 dark:bg-slate-800/40"
                    : paymentMethod === "razorpay"
                    ? "cursor-pointer border-[#2B84EA] bg-blue-50/50 dark:bg-blue-950/30"
                    : "cursor-pointer border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    disabled={!razorpayInfo.configured}
                    checked={paymentMethod === "razorpay"}
                    onChange={() => setPaymentMethod("razorpay")}
                    className="mt-1 h-4 w-4 accent-[#2B84EA]"
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Razorpay Online Checkout (UPI / Cards / Netbanking)
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-bold text-white ${
                          razorpayInfo.configured ? "bg-[#072654]" : "bg-slate-500"
                        }`}
                      >
                        {razorpayInfo.configured ? "RAZORPAY ACTIVE" : "NEEDS API KEYS"}
                      </span>
                    </div>
                    {razorpayInfo.configured ? (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        Instant UPI, Cards, Wallets & Netbanking via official Razorpay Checkout.
                      </p>
                    ) : (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                        <Info className="h-3.5 w-3.5 shrink-0" />
                        Add key_id and key_secret in <code className="font-mono">razorpay-keys.json</code> to
                        activate online payments.
                      </p>
                    )}
                  </div>
                </div>
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  paymentMethod === "wallet"
                    ? "border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/30"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "wallet"}
                    onChange={() => setPaymentMethod("wallet")}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">Full SwiftWallet Pay</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Available balance: {formatINR(user?.walletBalancePaise || 0)}
                    </p>
                  </div>
                </div>
                <Wallet className="h-5 w-5 text-emerald-600" />
              </label>

              <label
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                  paymentMethod === "cod"
                    ? "border-[#FF5A36] bg-[#FFF1ED]/50 dark:bg-[#2a1714]"
                    : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === "cod"}
                    onChange={() => setPaymentMethod("cod")}
                    className="h-4 w-4 accent-[#FF5A36]"
                  />
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {fulfillmentType === "pickup" ? "Pay at Pickup Counter (UPI / Cash)" : "Cash / UPI on Delivery"}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {fulfillmentType === "pickup"
                        ? "Pay directly when collecting with your code"
                        : "Pay via cash or scan rider QR at doorstep"}
                    </p>
                  </div>
                </div>
                <Banknote className="h-5 w-5 text-slate-600 dark:text-slate-300" />
              </label>
            </div>
          </section>
        </div>

        {/* Right Column */}
        <div className="space-y-5 lg:col-span-5">
          <div className="sticky top-22 space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Order Summary</h2>

            <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
              {activeItems.map((item, idx) => (
                <div key={`${item.menuItemId}_${idx}`} className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <DietaryBadge tag={item.dietaryTag} />
                      <span className="font-bold text-slate-900 dark:text-white">
                        {item.quantity}× {item.name}
                      </span>
                    </div>
                    {item.participantName ? (
                      <p className="text-[11px] font-semibold text-[#FF5A36]">For {item.participantName}</p>
                    ) : null}
                    {item.selectedModifiers.length > 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {item.selectedModifiers.map((m) => m.optionName).join(", ")}
                      </p>
                    ) : null}
                  </div>
                  <span className="shrink-0 font-mono font-bold text-slate-800 dark:text-slate-200">
                    {formatINR(item.unitPricePaise * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Tag className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                    placeholder="Enter promo (e.g. SWIFT50)"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 font-mono text-xs font-bold uppercase text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleApplyPromo()}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-[#FF5A36] dark:bg-white dark:text-slate-900"
                >
                  Apply
                </button>
              </div>
              {promoMsg ? (
                <p className={`text-xs font-semibold ${promoMsg.ok ? "text-emerald-600" : "text-rose-600"}`}>
                  {promoMsg.text}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-1.5">
                {promos.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => void handleApplyPromo(p.code)}
                    className="rounded-lg border border-dashed border-slate-300 px-2 py-1 font-mono text-[10px] font-bold text-slate-700 hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:text-slate-300"
                  >
                    {p.code}
                  </button>
                ))}
              </div>
            </div>

            {fulfillmentType === "delivery" ? (
              <div className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800 dark:text-slate-200">Tip Your Delivery Rider</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">100% goes to rider</span>
                </div>
                <div className="grid grid-cols-4 gap-2">
                  {[0, 20, 30, 50].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setTipRupees(amt)}
                      className={`rounded-xl border py-1.5 font-mono text-xs font-bold transition ${
                        tipRupees === amt
                          ? "border-[#FF5A36] bg-[#FFF1ED] text-[#FF5A36] dark:bg-[#2a1714]"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      {amt === 0 ? "No Tip" : `₹${amt}`}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs font-semibold text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                Self Pickup selected — Delivery Fee & Rider Tip waived!
              </div>
            )}

            {quote ? (
              <div className="space-y-2 border-t border-slate-100 pt-4 text-xs dark:border-slate-800">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t(locale, "itemTotal")}</span>
                  <span className="font-mono font-semibold">{formatINR(quote.subtotalPaise)}</span>
                </div>
                {quote.discountPaise > 0 ? (
                  <div className="flex justify-between font-bold text-emerald-600">
                    <span>Promo Discount ({appliedPromo?.code})</span>
                    <span className="font-mono">-{formatINR(quote.discountPaise)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t(locale, "deliveryFee")}</span>
                  <span className="font-mono font-semibold">
                    {quote.deliveryFeePaise === 0 ? (
                      <span className="font-bold text-emerald-600">FREE</span>
                    ) : (
                      formatINR(quote.deliveryFeePaise)
                    )}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t(locale, "platformFee")}</span>
                  <span className="font-mono font-semibold">{formatINR(quote.platformFeePaise)}</span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>{t(locale, "gst")}</span>
                  <span className="font-mono font-semibold">{formatINR(quote.gstPaise)}</span>
                </div>
                {quote.tipPaise > 0 ? (
                  <div className="flex justify-between text-slate-600 dark:text-slate-400">
                    <span>{t(locale, "riderTip")}</span>
                    <span className="font-mono font-semibold">{formatINR(quote.tipPaise)}</span>
                  </div>
                ) : null}
                {quote.walletUsedPaise > 0 ? (
                  <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                    <span>SwiftWallet Applied</span>
                    <span className="font-mono">-{formatINR(quote.walletUsedPaise)}</span>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-slate-200 pt-3 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                  <span>{t(locale, "toPay")}</span>
                  <span className="font-mono text-base">
                    {formatINR(paymentMethod === "wallet" ? quote.grossTotalPaise : quote.payablePaise)}
                  </span>
                </div>
              </div>
            ) : null}

            <motion.button
              whileTap={{ scale: 0.98 }}
              type="button"
              disabled={placing || (Boolean(user) && !quote)}
              onClick={() => void handlePlaceOrder()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#FF5A36] py-4 text-sm font-extrabold text-white shadow-lg shadow-[#FF5A36]/25 transition hover:bg-[#E64827] disabled:opacity-60"
            >
              {placing
                ? "Processing Order..."
                : !user
                ? `${t(locale, "signIn")} • ${formatINR(quote?.payablePaise || 0)}`
                : paymentMethod === "razorpay" && (quote?.payablePaise || 0) > 0
                ? `Pay ${formatINR(quote?.payablePaise || 0)} via Razorpay`
                : `${t(locale, "placeOrder")} • ${formatINR(
                    paymentMethod === "wallet" ? quote?.grossTotalPaise || 0 : quote?.payablePaise || 0
                  )}`}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
