"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarOff,
  CheckCircle2,
  ChefHat,
  Clock,
  Edit3,
  IndianRupee,
  Plus,
  Power,
  RefreshCw,
  Store,
  Trash2,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR, getStatusMeta } from "@/lib/format";
import type { DietaryTag, MenuCategory, MenuItem, Order, OrderStatus, Restaurant } from "@/lib/types";

interface PartnerAnalytics {
  totalOrders: number;
  activeQueueCount: number;
  grossRevenuePaise: number;
  commissionPaise: number;
  netPayoutPaise: number;
  topDishes: Array<{ name: string; count: number; revenuePaise: number }>;
}

const COMMON_ALLERGENS = ["Dairy", "Nuts", "Gluten", "Soy", "Egg", "Shellfish", "Sesame"];

export default function PartnerPortalPage() {
  const { user, setIsAuthModalOpen, showToast } = useApp();

  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedRestId, setSelectedRestId] = useState<string>("");
  const [activeRestaurant, setActiveRestaurant] = useState<Restaurant | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [analytics, setAnalytics] = useState<PartnerAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  const [kitchenName, setKitchenName] = useState("");
  const [kitchenArea, setKitchenArea] = useState("Indiranagar");
  const [kitchenDesc, setKitchenDesc] = useState("");
  const [creatingKitchen, setCreatingKitchen] = useState(false);

  const [tab, setTab] = useState<"orders" | "menu" | "analytics">("orders");
  const [queueFilter, setQueueFilter] = useState<"active" | "all" | "completed">("active");
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  // Store busy / reopen / pickup quick inputs
  const [nextOpenInput, setNextOpenInput] = useState("");
  const [pickupNoteInput, setPickupNoteInput] = useState("");

  // New Menu Item Form
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPrice, setNewPrice] = useState("249");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newTag, setNewTag] = useState<DietaryTag>("veg");
  const [newBestseller, setNewBestseller] = useState(false);
  const [newPortionSize, setNewPortionSize] = useState("400g (Serves 1-2)");
  const [newIngredients, setNewIngredients] = useState("");
  const [newAllergens, setNewAllergens] = useState<string[]>([]);

  // Inline Edit Disclosures State
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editPortion, setEditPortion] = useState("");
  const [editIngredients, setEditIngredients] = useState("");
  const [editAllergens, setEditAllergens] = useState<string[]>([]);

  const isAuthorized = Boolean(user);

  const loadDashboard = useCallback(
    async (restId?: string) => {
      if (!isAuthorized) {
        setLoading(false);
        return;
      }
      const query = restId ? `?restaurantId=${encodeURIComponent(restId)}` : "";
      const res = await fetch(`/api/partner/dashboard${query}`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setRestaurants(data.restaurants || []);
        const rest: Restaurant | null = data.activeRestaurant || null;
        setActiveRestaurant(rest);
        if (rest) {
          setNextOpenInput(rest.nextOpenAt || "");
          setPickupNoteInput(rest.pickupInstructions || "");
          if (!restId) setSelectedRestId(rest.id);
        }
        setOrders(data.orders || []);
        setCategories(data.categories || []);
        setMenuItems(data.menuItems || []);
        setAnalytics(data.analytics || null);
        if (data.categories?.length && !newCategoryId) {
          setNewCategoryId(data.categories[0].id);
        }
      }
      setLoading(false);
    },
    [isAuthorized, newCategoryId]
  );

  useEffect(() => {
    void loadDashboard(selectedRestId || undefined);
    if (!isAuthorized) return;
    const timer = setInterval(() => void loadDashboard(selectedRestId || undefined), 5000);
    return () => clearInterval(timer);
  }, [isAuthorized, selectedRestId, loadDashboard]);

  const handleStatusChange = async (orderId: string, status: OrderStatus, otp?: string) => {
    const res = await fetch(`/api/partner/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, otp }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Could not update order status", "error");
      return;
    }
    showToast(`Order #${data.order.orderNumber} → ${getStatusMeta(status).label}`, "success");
    await loadDashboard(selectedRestId || undefined);
  };

  const handleUpdateRestaurant = async (
    payload: {
      isOpen?: boolean;
      busyExtraMins?: number;
      scheduledSlotsEnabled?: boolean;
      nextOpenAt?: string;
      supportsPickup?: boolean;
      pickupInstructions?: string;
    },
    msg: string
  ) => {
    if (!activeRestaurant) return;
    const res = await fetch("/api/partner/restaurant", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId: activeRestaurant.id,
        ...payload,
      }),
    });
    if (res.ok) {
      showToast(msg, "info");
      await loadDashboard(activeRestaurant.id);
    } else {
      const err = await res.json();
      showToast(err.error || "Failed to update settings", "error");
    }
  };

  const handleToggleItemStock = async (item: MenuItem) => {
    const res = await fetch("/api/partner/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId: item.id, isAvailable: !item.isAvailable }),
    });
    if (res.ok) {
      showToast(`${item.name} marked ${!item.isAvailable ? "In Stock" : "Sold Out"}`, "info");
      await loadDashboard(activeRestaurant?.id);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const res = await fetch(`/api/partner/menu?itemId=${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      showToast("Dish removed from menu", "info");
      await loadDashboard(activeRestaurant?.id);
    }
  };

  const handleSaveDisclosures = async (itemId: string) => {
    const res = await fetch("/api/partner/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        itemId,
        portionSize: editPortion,
        ingredients: editIngredients,
        allergens: editAllergens,
      }),
    });
    if (res.ok) {
      showToast("Updated portion, ingredients & allergens!", "success");
      setEditingItemId(null);
      await loadDashboard(activeRestaurant?.id);
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant) return;
    const res = await fetch("/api/partner/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        restaurantId: activeRestaurant.id,
        categoryId: newCategoryId || categories[0]?.id,
        name: newName,
        description: newDesc,
        priceRupees: Number(newPrice),
        dietaryTag: newTag,
        isBestseller: newBestseller,
        portionSize: newPortionSize,
        ingredients: newIngredients,
        allergens: newAllergens,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Failed to add dish", "error");
      return;
    }
    setNewName("");
    setNewDesc("");
    setNewIngredients("");
    setNewAllergens([]);
    showToast(`Added "${data.item.name}" to live menu!`, "success");
    await loadDashboard(activeRestaurant.id);
  };

  if (!isAuthorized) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          <ChefHat className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Restaurant Partner Portal</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to launch your restaurant, toggle Busy Mode (+15m), manage pickup & delivery queues, and publish menu allergen details.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="rounded-2xl bg-[#FF5A36] px-6 py-3 text-sm font-extrabold text-white shadow-md hover:bg-[#E64827]"
        >
          Sign In to Partner Portal
        </button>
      </div>
    );
  }

  if (!loading && !activeRestaurant) {
    const handleLaunchKitchen = async (e: React.FormEvent) => {
      e.preventDefault();
      setCreatingKitchen(true);
      try {
        const res = await fetch("/api/partner/restaurant", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: kitchenName,
            area: kitchenArea,
            description: kitchenDesc,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error || "Could not create kitchen", "error");
          return;
        }
        showToast(`${data.restaurant.name} launched on SwiftBite!`, "success");
        await loadDashboard(data.restaurant.id);
      } finally {
        setCreatingKitchen(false);
      }
    };

    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <form
          onSubmit={handleLaunchKitchen}
          className="space-y-4 rounded-3xl border border-slate-200 bg-white p-7 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <ChefHat className="h-3.5 w-3.5" />
            Partner Onboarding
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Launch Your Partner Kitchen</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Register your restaurant, publish your menu with portion & allergen disclosures, and start receiving live orders.
          </p>
          <input
            type="text"
            required
            value={kitchenName}
            onChange={(e) => setKitchenName(e.target.value)}
            placeholder="Kitchen Name (e.g. Bengaluru Craft Kitchen)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <input
            type="text"
            required
            value={kitchenArea}
            onChange={(e) => setKitchenArea(e.target.value)}
            placeholder="Neighborhood / Area (e.g. Indiranagar)"
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <textarea
            rows={2}
            value={kitchenDesc}
            onChange={(e) => setKitchenDesc(e.target.value)}
            placeholder="Specialties & description..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          <button
            type="submit"
            disabled={creatingKitchen}
            className="w-full rounded-2xl bg-[#FF5A36] py-3 text-sm font-extrabold text-white hover:bg-[#E64827]"
          >
            {creatingKitchen ? "Creating Kitchen..." : "Create Partner Kitchen"}
          </button>
        </form>
      </div>
    );
  }

  const visibleOrders = orders.filter((o) => {
    if (queueFilter === "active") {
      return ["placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(o.status);
    }
    if (queueFilter === "completed") {
      return ["delivered", "cancelled", "rejected"].includes(o.status);
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Partner Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <ChefHat className="h-3.5 w-3.5" />
            Restaurant Partner Portal
          </span>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {activeRestaurant?.name || "Your Kitchen"}
            </h1>
            {restaurants.length > 1 ? (
              <select
                value={activeRestaurant?.id || ""}
                onChange={(e) => {
                  setSelectedRestId(e.target.value);
                  setNewCategoryId("");
                }}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {restaurants.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} ({r.status})
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          {activeRestaurant ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {activeRestaurant.area}, {activeRestaurant.city} • Delivery Radius: {activeRestaurant.deliveryRadiusKm} km • Commission:{" "}
              {(activeRestaurant.commissionBps / 100).toFixed(1)}%
            </p>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDashboard(activeRestaurant?.id)}
            className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Refresh Queue"
          >
            <RefreshCw className="h-4 w-4" />
          </button>

          {activeRestaurant ? (
            <>
              <button
                type="button"
                onClick={() =>
                  void handleUpdateRestaurant(
                    { busyExtraMins: activeRestaurant.busyExtraMins > 0 ? 0 : 15 },
                    activeRestaurant.busyExtraMins > 0
                      ? "Busy Mode cleared — prep estimates back to normal"
                      : "Kitchen Busy Mode ON: +15 mins added to prep estimates"
                  )
                }
                className={`flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                  activeRestaurant.busyExtraMins > 0
                    ? "bg-amber-500 text-white hover:bg-amber-600"
                    : "border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                }`}
              >
                <AlertTriangle className="h-4 w-4" />
                {activeRestaurant.busyExtraMins > 0
                  ? `Busy Mode (+${activeRestaurant.busyExtraMins}m)`
                  : "Enable +15m Busy Mode"}
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleUpdateRestaurant(
                    { scheduledSlotsEnabled: !activeRestaurant.scheduledSlotsEnabled },
                    !activeRestaurant.scheduledSlotsEnabled
                      ? "Scheduled delivery slots re-enabled"
                      : "Paused scheduled delivery slots (ASAP open)"
                  )
                }
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold transition ${
                  !activeRestaurant.scheduledSlotsEnabled
                    ? "bg-slate-800 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                <CalendarOff className="h-4 w-4" />
                {activeRestaurant.scheduledSlotsEnabled ? "Scheduled Slots ON" : "Scheduled Slots PAUSED"}
              </button>

              <button
                type="button"
                onClick={() =>
                  void handleUpdateRestaurant(
                    { isOpen: !activeRestaurant.isOpen },
                    !activeRestaurant.isOpen
                      ? `${activeRestaurant.name} is now OPEN`
                      : `${activeRestaurant.name} is PAUSED`
                  )
                }
                className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                  activeRestaurant.isOpen
                    ? "bg-emerald-600 text-white hover:bg-emerald-700"
                    : "bg-rose-600 text-white hover:bg-rose-700"
                }`}
              >
                <Power className="h-4 w-4" />
                {activeRestaurant.isOpen ? "Accepting Orders (OPEN)" : "Paused (CLOSED)"}
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Busy / Reopen / Pickup Settings Quick Strip */}
      {activeRestaurant ? (
        <div className="grid gap-3 rounded-3xl border border-slate-200 bg-white p-4 sm:grid-cols-12 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 sm:col-span-4">
            <label className="text-[11px] font-bold text-slate-500">Reopen Text:</label>
            <input
              type="text"
              value={nextOpenInput}
              onChange={(e) => setNextOpenInput(e.target.value)}
              placeholder="e.g. Today, 4:00 PM"
              className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex items-center gap-2 sm:col-span-5">
            <label className="text-[11px] font-bold text-slate-500">Pickup Counter:</label>
            <input
              type="text"
              value={pickupNoteInput}
              onChange={(e) => setPickupNoteInput(e.target.value)}
              placeholder="Entrance / pickup shelf note..."
              className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
          </div>
          <div className="flex items-center justify-end gap-2 sm:col-span-3">
            <button
              type="button"
              onClick={() =>
                void handleUpdateRestaurant(
                  { supportsPickup: !activeRestaurant.supportsPickup },
                  !activeRestaurant.supportsPickup ? "Self Pickup enabled" : "Self Pickup disabled"
                )
              }
              className={`rounded-xl px-3 py-1.5 text-[11px] font-bold ${
                activeRestaurant.supportsPickup
                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800"
              }`}
            >
              Pickup: {activeRestaurant.supportsPickup ? "ON" : "OFF"}
            </button>
            <button
              type="button"
              onClick={() =>
                void handleUpdateRestaurant(
                  { nextOpenAt: nextOpenInput, pickupInstructions: pickupNoteInput },
                  "Saved reopen & pickup notes"
                )
              }
              className="rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-extrabold text-white hover:bg-[#FF5A36] dark:bg-white dark:text-slate-900"
            >
              Save Settings
            </button>
          </div>
        </div>
      ) : null}

      {/* KPI Strip */}
      {analytics ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Active Kitchen Queue</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#FF5A36]">
              {analytics.activeQueueCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Fulfilled Orders</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {analytics.totalOrders}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Gross Food Sales</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-900 dark:text-white">
              {formatINR(analytics.grossRevenuePaise)}
            </p>
          </div>
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Net Partner Payout</p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700 dark:text-emerald-300">
              {formatINR(analytics.netPayoutPaise)}
            </p>
          </div>
        </div>
      ) : null}

      {/* Main Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "orders" as const, label: "Live Order Queue", icon: Clock },
            { id: "menu" as const, label: `Menu & Disclosures (${menuItems.length})`, icon: UtensilsCrossed },
            { id: "analytics" as const, label: "Top Dishes & Payouts", icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                  tab === item.id
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                    : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {tab === "orders" ? (
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {(["active", "all", "completed"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setQueueFilter(f)}
                className={`rounded-lg px-3 py-1 text-xs font-bold capitalize ${
                  queueFilter === f
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white"
                    : "text-slate-600 dark:text-slate-400"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading kitchen operations...
        </div>
      ) : null}

      {/* TAB 1: Live Order Queue */}
      {!loading && tab === "orders" ? (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleOrders.length === 0 ? (
            <div className="col-span-full rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              No orders in this queue right now.
            </div>
          ) : (
            visibleOrders.map((ord) => {
              const meta = getStatusMeta(ord.status);
              const isPickup = ord.fulfillmentType === "pickup";
              return (
                <div
                  key={ord.id}
                  className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
                          #{ord.orderNumber}
                        </span>
                        {isPickup ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            <Store className="h-3 w-3" />
                            Self Pickup • {ord.pickupCode}
                          </span>
                        ) : null}
                      </div>
                      <span className={`rounded-full border px-3 py-1 text-xs font-extrabold ${meta.badgeClass}`}>
                        {meta.label}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400">{formatDateTime(ord.createdAt)}</p>

                    <div className="space-y-1.5 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800">
                      {ord.items?.map((it) => (
                        <div key={it.id} className="flex justify-between gap-2">
                          <div>
                            <span className="font-bold text-slate-900 dark:text-white">
                              {it.quantity}× {it.itemName}
                            </span>
                            {it.selectedModifiers.length > 0 ? (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {it.selectedModifiers.map((m) => m.optionName).join(", ")}
                              </p>
                            ) : null}
                          </div>
                          <span className="font-mono font-bold text-slate-700 dark:text-slate-200">
                            {formatINR(it.totalPaise)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {ord.deliveryInstructions ? (
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                        Customer Note: {ord.deliveryInstructions}
                      </p>
                    ) : null}

                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                      <span>
                        Subtotal:{" "}
                        <strong className="font-mono text-slate-900 dark:text-white">
                          {formatINR(ord.subtotalPaise)}
                        </strong>
                      </span>
                      <span>
                        Payment:{" "}
                        <strong className="uppercase">
                          {ord.paymentMethod} ({ord.paymentStatus})
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                    {ord.status === "placed" ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(ord.id, "accepted")}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Accept Order
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(ord.id, "rejected")}
                          className="flex items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          <XCircle className="h-4 w-4" />
                          Reject
                        </button>
                      </div>
                    ) : null}

                    {ord.status === "accepted" ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ord.id, "preparing")}
                        className="w-full rounded-xl bg-indigo-600 py-2.5 text-xs font-extrabold text-white hover:bg-indigo-700"
                      >
                        Start Preparing in Kitchen
                      </button>
                    ) : null}

                    {ord.status === "preparing" ? (
                      <button
                        type="button"
                        onClick={() => void handleStatusChange(ord.id, "ready_for_pickup")}
                        className="w-full rounded-xl bg-teal-600 py-2.5 text-xs font-extrabold text-white hover:bg-teal-700"
                      >
                        {isPickup ? "Mark Ready at Pickup Counter" : "Mark Packed & Ready for Pickup"}
                      </button>
                    ) : null}

                    {ord.status === "ready_for_pickup" ? (
                      isPickup ? (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder={`Pickup Code (${ord.pickupCode})`}
                            value={otpInputs[ord.id] ?? ord.pickupCode ?? ord.deliveryOtp}
                            onChange={(e) =>
                              setOtpInputs((prev) => ({ ...prev, [ord.id]: e.target.value }))
                            }
                            className="w-36 rounded-xl border border-slate-200 bg-white px-3 py-2 text-center font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleStatusChange(
                                ord.id,
                                "delivered",
                                otpInputs[ord.id] ?? ord.pickupCode ?? ord.deliveryOtp
                              )
                            }
                            className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                          >
                            Verify Code & Hand Over
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void handleStatusChange(ord.id, "out_for_delivery")}
                          className="w-full rounded-xl bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white hover:bg-[#E64827]"
                        >
                          Dispatch with Delivery Rider
                        </button>
                      )
                    ) : null}

                    {ord.status === "out_for_delivery" ? (
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Customer Delivery OTP:{" "}
                          <span className="font-mono font-bold text-slate-900 dark:text-white">
                            {ord.deliveryOtp}
                          </span>
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={4}
                            placeholder="4-digit OTP"
                            value={otpInputs[ord.id] ?? ord.deliveryOtp}
                            onChange={(e) =>
                              setOtpInputs((prev) => ({ ...prev, [ord.id]: e.target.value }))
                            }
                            className="w-28 rounded-xl border border-slate-200 bg-white px-3 py-2 text-center font-mono text-xs font-bold text-slate-900 outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              void handleStatusChange(
                                ord.id,
                                "delivered",
                                otpInputs[ord.id] ?? ord.deliveryOtp
                              )
                            }
                            className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-extrabold text-white hover:bg-emerald-700"
                          >
                            Verify OTP & Complete
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : null}

      {/* TAB 2: Menu Studio CRUD + Portions, Ingredients & Allergens */}
      {!loading && tab === "menu" ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleAddMenuItem}
            className="h-fit space-y-3 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <Plus className="h-4 w-4 text-[#FF5A36]" />
              Add New Dish
            </h2>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Dish name (e.g. Kashmiri Mutton Rogan Josh)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <textarea
              rows={2}
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              placeholder="Short appetizing description..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  Price (₹)
                </label>
                <input
                  type="number"
                  min={20}
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                  Dietary Tag
                </label>
                <select
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value as DietaryTag)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="veg">Veg</option>
                  <option value="non_veg">Non-Veg</option>
                  <option value="vegan">Vegan</option>
                  <option value="egg">Egg</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">Category</label>
              <select
                value={newCategoryId}
                onChange={(e) => setNewCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Portion Size
              </label>
              <input
                type="text"
                value={newPortionSize}
                onChange={(e) => setNewPortionSize(e.target.value)}
                placeholder="e.g. 500ml bowl (Serves 1)"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Key Ingredients
              </label>
              <input
                type="text"
                value={newIngredients}
                onChange={(e) => setNewIngredients(e.target.value)}
                placeholder="Basmati rice, saffron, ghee, whole spices..."
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                Allergens
              </label>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_ALLERGENS.map((alg) => {
                  const checked = newAllergens.includes(alg);
                  return (
                    <button
                      key={alg}
                      type="button"
                      onClick={() =>
                        setNewAllergens((prev) =>
                          prev.includes(alg) ? prev.filter((x) => x !== alg) : [...prev, alg]
                        )
                      }
                      className={`rounded-lg border px-2 py-1 text-[10px] font-bold ${
                        checked
                          ? "border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
                          : "border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {alg}
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={newBestseller}
                onChange={(e) => setNewBestseller(e.target.checked)}
                className="h-4 w-4 accent-[#FF5A36]"
              />
              Feature as Bestseller
            </label>
            <button
              type="submit"
              className="w-full rounded-2xl bg-[#FF5A36] py-3 text-xs font-extrabold text-white hover:bg-[#E64827]"
            >
              Publish Dish to Storefront
            </button>
          </form>

          <div className="space-y-3 lg:col-span-8">
            {menuItems.map((item) => {
              const hasDisclosures = Boolean(
                item.portionSize || item.ingredients || (item.allergens && item.allergens.length > 0)
              );
              const isEditing = editingItemId === item.id;
              return (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="h-14 w-14 rounded-xl object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <DietaryBadge tag={item.dietaryTag} />
                          <h3 className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                            {item.name}
                          </h3>
                          {!hasDisclosures ? (
                            <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                              Missing Disclosures
                            </span>
                          ) : null}
                        </div>
                        <p className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                          {formatINR(item.pricePaise)}
                          {item.portionSize ? ` • ${item.portionSize}` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditing) {
                            setEditingItemId(null);
                          } else {
                            setEditingItemId(item.id);
                            setEditPortion(item.portionSize || "");
                            setEditIngredients(item.ingredients || "");
                            setEditAllergens(item.allergens || []);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:border-[#FF5A36] dark:border-slate-700 dark:text-slate-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Details
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleItemStock(item)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          item.isAvailable
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "bg-slate-100 text-slate-500 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
                        }`}
                      >
                        {item.isAvailable ? "In Stock" : "Sold Out"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteItem(item.id)}
                        className="rounded-xl p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        title="Delete dish"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800">
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          value={editPortion}
                          onChange={(e) => setEditPortion(e.target.value)}
                          placeholder="Portion size (e.g. 350g)"
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <input
                          value={editIngredients}
                          onChange={(e) => setEditIngredients(e.target.value)}
                          placeholder="Ingredients..."
                          className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap gap-1.5">
                          {COMMON_ALLERGENS.map((alg) => (
                            <button
                              key={alg}
                              type="button"
                              onClick={() =>
                                setEditAllergens((prev) =>
                                  prev.includes(alg) ? prev.filter((x) => x !== alg) : [...prev, alg]
                                )
                              }
                              className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                                editAllergens.includes(alg)
                                  ? "border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
                                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                              }`}
                            >
                              {alg}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleSaveDisclosures(item.id)}
                          className="rounded-xl bg-emerald-600 px-3.5 py-1.5 font-bold text-white"
                        >
                          Save Disclosures
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* TAB 3: Top Dishes & Payouts */}
      {!loading && tab === "analytics" && analytics ? (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Top Selling Dishes</h2>
            {analytics.topDishes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No orders recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {analytics.topDishes.map((d) => {
                  const maxCount = Math.max(...analytics.topDishes.map((x) => x.count), 1);
                  return (
                    <div key={d.name} className="space-y-1 text-xs">
                      <div className="flex justify-between font-bold text-slate-800 dark:text-slate-200">
                        <span>{d.name}</span>
                        <span className="font-mono">
                          {d.count} sold • {formatINR(d.revenuePaise)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-[#FF5A36]"
                          style={{ width: `${Math.round((d.count / maxCount) * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <IndianRupee className="h-4 w-4 text-emerald-600" />
              Settlement Breakdown
            </h2>
            <div className="space-y-2.5 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Gross Item Revenue</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {formatINR(analytics.grossRevenuePaise)}
                </span>
              </div>
              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                <span>
                  Platform Fee ({((activeRestaurant?.commissionBps || 1800) / 100).toFixed(1)}%)
                </span>
                <span className="font-mono font-bold">-{formatINR(analytics.commissionPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-extrabold text-emerald-700 dark:border-slate-800 dark:text-emerald-400">
                <span>Net Payable to Bank</span>
                <span className="font-mono">{formatINR(analytics.netPayoutPaise)}</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
