"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  CreditCard,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Store,
  Tag,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR, getStatusMeta } from "@/lib/format";
import type { Order, PromoCode, Restaurant, RestaurantStatus } from "@/lib/types";

interface AdminOverviewData {
  kpis: {
    gmvPaise: number;
    netCommissionPaise: number;
    totalOrders: number;
    activeOrders: number;
    pendingRestaurants: number;
    totalUsers: number;
    interventionCount: number;
  };
  restaurants: Restaurant[];
  promos: PromoCode[];
  orders: Order[];
  interventionOrders: Order[];
  frictionMetrics: {
    zeroResultCount: number;
    checkoutFailureCount: number;
    lateDeliveryCount: number;
    recentEvents: Array<{
      id: string;
      eventType: string;
      neighborhood: string;
      queryText: string;
      errorMessage: string;
      createdAt: string;
    }>;
  };
  topRestaurants: Array<{ name: string; gmvPaise: number; orders: number }>;
  razorpayStatus: {
    configured: boolean;
    source: string;
    maskedKeyId: string;
    transactions: Array<{
      orderId: string;
      orderNumber: string;
      amountPaise: number;
      paymentStatus: string;
      razorpayOrderId: string | null;
      razorpayPaymentId: string | null;
      createdAt: string;
    }>;
  };
}

export default function AdminDashboardPage() {
  const { user, setIsAuthModalOpen, showToast } = useApp();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [tab, setTab] = useState<"restaurants" | "interventions" | "promos" | "orders" | "payments">("restaurants");
  const [loading, setLoading] = useState(true);

  const [promoCode, setPromoCode] = useState("");
  const [promoTitle, setPromoTitle] = useState("");
  const [promoType, setPromoType] = useState<"percent" | "flat">("percent");
  const [promoVal, setPromoVal] = useState("25");
  const [promoMax, setPromoMax] = useState("150");
  const [promoMin, setPromoMin] = useState("249");

  const isAdmin = user?.role === "admin";

  const loadOverview = useCallback(async () => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (res.ok) {
      setData(await res.json());
    }
    setLoading(false);
  }, [isAdmin]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleRestaurantUpdate = async (id: string, status?: RestaurantStatus, commissionBps?: number) => {
    const res = await fetch(`/api/admin/restaurants/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, commissionBps }),
    });
    if (res.ok) {
      showToast("Restaurant governance updated", "success");
      await loadOverview();
    }
  };

  const handleInterventionAction = async (
    orderId: string,
    payload: { action: "resolve" | "extend_eta" | "credit_goodwill"; note?: string; extraMins?: number; goodwillRupees?: number },
    msg: string
  ) => {
    const res = await fetch(`/api/admin/interventions/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      showToast(msg, "success");
      await loadOverview();
    } else {
      const err = await res.json();
      showToast(err.error || "Failed to update intervention", "error");
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/promos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: promoCode,
        title: promoTitle,
        discountType: promoType,
        discountValue: Number(promoVal),
        maxDiscountRupees: Number(promoMax),
        minOrderRupees: Number(promoMin),
      }),
    });
    const body = await res.json();
    if (!res.ok) {
      showToast(body.error || "Could not create promo", "error");
      return;
    }
    setPromoCode("");
    setPromoTitle("");
    showToast(`Promo ${body.promo.code} created!`, "success");
    await loadOverview();
  };

  const handleTogglePromo = async (promo: PromoCode) => {
    const res = await fetch("/api/admin/promos", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: promo.id, isActive: !promo.isActive }),
    });
    if (res.ok) {
      showToast(`Promo ${promo.code} ${!promo.isActive ? "activated" : "paused"}`, "info");
      await loadOverview();
    }
  };

  const handleAdminRefund = async (orderId: string) => {
    const res = await fetch(`/api/admin/orders/${orderId}/refund`, { method: "POST" });
    const body = await res.json();
    if (!res.ok) {
      showToast(body.error || "Could not refund order", "error");
      return;
    }
    showToast(`Instant SwiftWallet refund issued for #${body.order.orderNumber}`, "success");
    await loadOverview();
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
          <ShieldCheck className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          {user
            ? "Your signed-in account does not have administrator privileges on this platform."
            : "Please sign in with an authorized administrator email to open Platform Operations."}
        </p>
        {!user ? (
          <button
            type="button"
            onClick={() => setIsAuthModalOpen(true)}
            className="rounded-2xl bg-slate-900 px-6 py-3 text-sm font-extrabold text-white hover:bg-[#FF5A36] dark:bg-white dark:text-slate-900"
          >
            Sign In as Administrator
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Platform Operations & Friction Telemetry
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">SwiftBite Admin Console</h1>
        </div>

        <button
          type="button"
          onClick={() => void loadOverview()}
          className="flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Telemetry
        </button>
      </div>

      {loading || !data ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading platform metrics...
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Platform GMV</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {formatINR(data.kpis.gmvPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900 dark:bg-emerald-950/40">
              <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">Net Commission</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-emerald-700 dark:text-emerald-300">
                {formatINR(data.kpis.netCommissionPaise)}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Active Live Orders</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-[#FF5A36]">
                {data.kpis.activeOrders}
              </p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 dark:border-amber-900 dark:bg-amber-950/40">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">Pending Approvals</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-amber-700 dark:text-amber-300">
                {data.kpis.pendingRestaurants}
              </p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 dark:border-rose-900 dark:bg-rose-950/40">
              <p className="text-xs font-bold text-rose-800 dark:text-rose-300">Need Intervention</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-rose-700 dark:text-rose-300">
                {data.kpis.interventionCount}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Total Users</p>
              <p className="mt-1 font-mono text-xl font-extrabold text-slate-900 dark:text-white">
                {data.kpis.totalUsers}
              </p>
            </div>
          </div>

          {/* Top GMV Chart */}
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Restaurant GMV Leaderboard</h2>
            <div className="grid gap-3 md:grid-cols-2">
              {data.topRestaurants.slice(0, 6).map((tr) => {
                const maxGmv = Math.max(...data.topRestaurants.map((x) => x.gmvPaise), 1);
                return (
                  <div key={tr.name} className="space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-slate-800 dark:text-slate-200">
                      <span>{tr.name}</span>
                      <span className="font-mono">
                        {formatINR(tr.gmvPaise)} ({tr.orders} {tr.orders === 1 ? "order" : "orders"})
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600"
                        style={{ width: `${Math.max(6, Math.round((tr.gmvPaise / maxGmv) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: "restaurants" as const, label: `Restaurants (${data.restaurants.length})`, icon: Store },
              {
                id: "interventions" as const,
                label: `Interventions & Friction (${data.interventionOrders.length})`,
                icon: Activity,
              },
              { id: "promos" as const, label: `Promo Engine (${data.promos.length})`, icon: Tag },
              { id: "orders" as const, label: `Orders & Refunds (${data.orders.length})`, icon: RotateCcw },
              { id: "payments" as const, label: "Razorpay Gateway", icon: CreditCard },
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

          {/* Interventions & 3 Friction Metrics Tab */}
          {tab === "interventions" ? (
            <div className="space-y-6">
              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/50 dark:bg-amber-950/30">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    1. Zero-Result Searches
                  </p>
                  <p className="mt-1 font-mono text-3xl font-black text-slate-900 dark:text-white">
                    {data.frictionMetrics.zeroResultCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Spot missing cuisines, dishes, or underserved areas first.
                  </p>
                </div>
                <div className="rounded-3xl border border-rose-200 bg-rose-50/70 p-5 dark:border-rose-900/50 dark:bg-rose-950/30">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-rose-800 dark:text-rose-300">
                    2. Checkout Failures
                  </p>
                  <p className="mt-1 font-mono text-3xl font-black text-slate-900 dark:text-white">
                    {data.frictionMetrics.checkoutFailureCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Delivery zone rejections, payment blocks, or closed slots.
                  </p>
                </div>
                <div className="rounded-3xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-900/50 dark:bg-indigo-950/30">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
                    3. Late Deliveries
                  </p>
                  <p className="mt-1 font-mono text-3xl font-black text-slate-900 dark:text-white">
                    {data.frictionMetrics.lateDeliveryCount}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    Rider-flagged delays and ETA overruns needing ops care.
                  </p>
                </div>
              </div>

              {/* Active Intervention Queue */}
              <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  Orders Needing Intervention ({data.interventionOrders.length})
                </h2>

                {data.interventionOrders.length === 0 ? (
                  <p className="rounded-2xl bg-emerald-50/70 p-6 text-center text-xs font-bold text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300">
                    All live orders are running within ETA — no interventions required.
                  </p>
                ) : (
                  <div className="grid gap-3 md:grid-cols-2">
                    {data.interventionOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="space-y-3 rounded-2xl border border-rose-200 bg-rose-50/30 p-4 text-xs dark:border-rose-900/40 dark:bg-rose-950/20"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-mono text-sm font-black text-slate-900 dark:text-white">
                            #{ord.orderNumber} • {ord.restaurantName}
                          </span>
                          <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${getStatusMeta(ord.status).badgeClass}`}>
                            {getStatusMeta(ord.status).label}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-300">
                          {ord.riderDelayReason || ord.interventionNote || "Exceeded estimated delivery ETA."}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleInterventionAction(
                                ord.id,
                                { action: "extend_eta", extraMins: 15 },
                                `Extended ETA +15m and notified customer for #${ord.orderNumber}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
                          >
                            <Clock className="h-3.5 w-3.5" />
                            Extend ETA +15m
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleInterventionAction(
                                ord.id,
                                { action: "credit_goodwill", goodwillRupees: 50 },
                                `Credited ₹50 goodwill wallet bonus for #${ord.orderNumber}`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            ₹50 Goodwill Credit
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleInterventionAction(
                                ord.id,
                                { action: "resolve", note: "Checked with rider & resolved" },
                                `Marked #${ord.orderNumber} resolved`
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Resolve
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Friction Event Feed */}
              <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                  Recent Customer Friction Event Stream
                </h2>
                {data.frictionMetrics.recentEvents.length === 0 ? (
                  <p className="text-xs text-slate-500">No friction events recorded yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
                    {data.frictionMetrics.recentEvents.map((ev) => (
                      <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                            {ev.eventType}
                          </span>
                          {ev.neighborhood ? (
                            <span className="font-bold text-[#FF5A36]">{ev.neighborhood}</span>
                          ) : null}
                          <span className="text-slate-700 dark:text-slate-300">
                            {ev.queryText || ev.errorMessage || "Recorded event"}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-400">{formatDateTime(ev.createdAt)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}

          {/* Restaurants Table */}
          {tab === "restaurants" ? (
            <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Kitchen</th>
                    <th className="px-5 py-3.5">Area</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Commission</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.restaurants.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3.5">
                        <p className="font-extrabold text-slate-900 dark:text-white">{r.name}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{r.cuisines.join(", ")}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300">{r.area}</td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            r.status === "approved"
                              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : r.status === "pending"
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                              : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <select
                          value={r.commissionBps}
                          onChange={(e) =>
                            void handleRestaurantUpdate(r.id, undefined, Number(e.target.value))
                          }
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        >
                          {[1200, 1500, 1700, 1800, 2000, 2200, 2500].map((bps) => (
                            <option key={bps} value={bps}>
                              {(bps / 100).toFixed(0)}%
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="space-x-2 px-5 py-3.5 text-right">
                        {r.status !== "approved" ? (
                          <button
                            type="button"
                            onClick={() => void handleRestaurantUpdate(r.id, "approved")}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRestaurantUpdate(r.id, "suspended")}
                            className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                          >
                            Suspend
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* Promo Engine */}
          {tab === "promos" ? (
            <div className="grid gap-6 lg:grid-cols-12">
              <form
                onSubmit={handleCreatePromo}
                className="h-fit space-y-3 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                  <Plus className="h-4 w-4 text-[#FF5A36]" />
                  Create Promo Coupon
                </h2>
                <input
                  type="text"
                  required
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="Code (e.g. WEEKEND25)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-bold uppercase text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <input
                  type="text"
                  required
                  value={promoTitle}
                  onChange={(e) => setPromoTitle(e.target.value)}
                  placeholder="Display Title (e.g. 25% OFF Weekend)"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={promoType}
                    onChange={(e) => setPromoType(e.target.value as "percent" | "flat")}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="flat">Flat (₹)</option>
                  </select>
                  <input
                    type="number"
                    required
                    value={promoVal}
                    onChange={(e) => setPromoVal(e.target.value)}
                    placeholder="Value"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      Max Cap (₹)
                    </label>
                    <input
                      type="number"
                      value={promoMax}
                      onChange={(e) => setPromoMax(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                      Min Order (₹)
                    </label>
                    <input
                      type="number"
                      value={promoMin}
                      onChange={(e) => setPromoMin(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="w-full rounded-2xl bg-[#FF5A36] py-3 text-xs font-extrabold text-white hover:bg-[#E64827]"
                >
                  Launch Promo Code
                </button>
              </form>

              <div className="space-y-3 lg:col-span-8">
                {data.promos.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-[#FFF1ED] px-2.5 py-1 font-mono font-extrabold text-[#FF5A36] dark:bg-[#2a1714]">
                          {p.code}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{p.title}</span>
                      </div>
                      <p className="mt-1 text-slate-500 dark:text-slate-400">
                        Min {formatINR(p.minOrderPaise)} • Redeemed {p.usedCount}/{p.usageLimit}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleTogglePromo(p)}
                      className={`rounded-xl px-3.5 py-1.5 font-bold ${
                        p.isActive
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {p.isActive ? "Active" : "Paused"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Orders & Refunds */}
          {tab === "orders" ? (
            <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="px-5 py-3.5">Order</th>
                    <th className="px-5 py-3.5">Restaurant</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Payment</th>
                    <th className="px-5 py-3.5">Total</th>
                    <th className="px-5 py-3.5 text-right">Dispute Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.orders.map((o) => {
                    const meta = getStatusMeta(o.status);
                    const canRefund = !["cancelled", "rejected", "pending_payment"].includes(o.status);
                    return (
                      <tr key={o.id}>
                        <td className="px-5 py-3.5 font-mono font-bold text-slate-900 dark:text-white">
                          #{o.orderNumber}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-slate-800 dark:text-slate-200">
                          {o.restaurantName}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className={`rounded-full border px-2.5 py-0.5 font-bold ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 uppercase text-slate-600 dark:text-slate-300">
                          {o.paymentMethod} • {o.paymentStatus}
                        </td>
                        <td className="px-5 py-3.5 font-mono font-extrabold text-slate-900 dark:text-white">
                          {formatINR(o.totalPaise + o.walletUsedPaise)}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {canRefund ? (
                            <button
                              type="button"
                              onClick={() => void handleAdminRefund(o.id)}
                              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                            >
                              Refund to Wallet
                            </button>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {/* Razorpay Gateway Console */}
          {tab === "payments" ? (
            <div className="space-y-6">
              <div className="space-y-2 rounded-3xl border border-blue-200 bg-blue-50/70 p-6 dark:border-blue-900 dark:bg-blue-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-[#072654] dark:text-blue-200">
                    Razorpay Gateway Status
                  </h2>
                  <span
                    className={`rounded-full px-3 py-1 font-mono text-xs font-bold text-white ${
                      data.razorpayStatus.configured ? "bg-emerald-600" : "bg-amber-600"
                    }`}
                  >
                    {data.razorpayStatus.configured ? "LIVE KEYS ACTIVE" : "KEYS NOT CONFIGURED"}
                  </span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Source: <span className="font-mono font-bold">{data.razorpayStatus.source}</span> • Key:{" "}
                  <span className="font-mono font-bold">{data.razorpayStatus.maskedKeyId}</span>
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Paste <code className="rounded bg-white px-1.5 py-0.5 font-mono dark:bg-slate-800">RAZORPAY_KEY_ID</code>{" "}
                  and <code className="rounded bg-white px-1.5 py-0.5 font-mono dark:bg-slate-800">RAZORPAY_KEY_SECRET</code>{" "}
                  into <code className="rounded bg-white px-1.5 py-0.5 font-mono dark:bg-slate-800">razorpay-keys.json</code>{" "}
                  in the project root (picked up dynamically on each checkout) or in environment variables.
                </p>
              </div>

              <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="px-5 py-3.5">Order</th>
                      <th className="px-5 py-3.5">Razorpay Order ID</th>
                      <th className="px-5 py-3.5">Razorpay Payment ID</th>
                      <th className="px-5 py-3.5">Amount</th>
                      <th className="px-5 py-3.5">Status</th>
                      <th className="px-5 py-3.5">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.razorpayStatus.transactions.map((tx) => (
                      <tr key={tx.orderId}>
                        <td className="px-5 py-3 font-mono font-bold text-slate-900 dark:text-white">
                          #{tx.orderNumber}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300">
                          {tx.razorpayOrderId || "—"}
                        </td>
                        <td className="px-5 py-3 font-mono text-slate-600 dark:text-slate-300">
                          {tx.razorpayPaymentId || "—"}
                        </td>
                        <td className="px-5 py-3 font-mono font-extrabold text-slate-900 dark:text-white">
                          {formatINR(tx.amountPaise)}
                        </td>
                        <td className="px-5 py-3 font-bold uppercase text-emerald-700 dark:text-emerald-400">
                          {tx.paymentStatus}
                        </td>
                        <td className="px-5 py-3 text-slate-500 dark:text-slate-400">
                          {formatDateTime(tx.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
