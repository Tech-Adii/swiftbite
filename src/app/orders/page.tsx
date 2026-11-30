"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Package, Radio, RotateCcw, Store, Users } from "lucide-react";
import { SmartReorderModal } from "@/components/customer/SmartReorderModal";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR, getStatusMeta } from "@/lib/format";
import type { GroupCart, Order } from "@/lib/types";

export default function OrdersListPage() {
  const router = useRouter();
  const { user, setIsAuthModalOpen, showToast } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [groupCarts, setGroupCarts] = useState<GroupCart[]>([]);
  const [loading, setLoading] = useState(true);
  const [reorderOrderId, setReorderOrderId] = useState<string | null>(null);
  const [headcounts, setHeadcounts] = useState<Record<string, string>>({});
  const [cloningId, setCloningId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      fetch("/api/orders", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { orders: [] })),
      fetch("/api/group-carts", { cache: "no-store" }).then((r) => (r.ok ? r.json() : { groupCarts: [] })),
    ])
      .then(([ordData, grpData]) => {
        setOrders(ordData.orders || []);
        const gList: GroupCart[] = grpData.groupCarts || [];
        setGroupCarts(gList);
        const hcMap: Record<string, string> = {};
        for (const g of gList) hcMap[g.id] = String(g.targetHeadcount || 4);
        setHeadcounts(hcMap);
      })
      .finally(() => setLoading(false));
  }, [user]);

  const handleRepeatTeamLunch = async (gc: GroupCart) => {
    setCloningId(gc.id);
    try {
      const res = await fetch("/api/group-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloneFromGroupId: gc.id,
          newHeadcount: Math.max(1, Number(headcounts[gc.id]) || gc.targetHeadcount || 4),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not repeat team lunch", "error");
        return;
      }
      showToast("Fresh Office Lunch room created — share link with teammates!", "success");
      router.push(`/group/${data.groupCart.code}`);
    } finally {
      setCloningId(null);
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <Package className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600" />
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Track & View Your Orders</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to inspect live order tracking, delivery OTPs, Smart Reorder, and saved Team Lunches.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="rounded-2xl bg-[#FF5A36] px-6 py-3 text-sm font-bold text-white hover:bg-[#E64827]"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:px-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Your Orders & Team Lunches</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live OpenFreeMap delivery telemetry, Smart Reorder checks, and repeatable Office Lunches
          </p>
        </div>
        <Link
          href="/"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          Order More Food
        </Link>
      </div>

      {/* Saved Reusable Group Orders */}
      {groupCarts.length > 0 ? (
        <section className="space-y-3 rounded-3xl border border-indigo-200 bg-indigo-50/40 p-5 dark:border-indigo-900/50 dark:bg-indigo-950/20">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <Users className="h-4 w-4 text-indigo-600" />
              Saved Team Lunches — Order Together Again
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Update headcount and launch a fresh room keeping the kitchen, team roster & per-person cap.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {groupCarts.map((gc) => (
              <div
                key={gc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-white p-4 dark:border-indigo-900/40 dark:bg-slate-900"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/group/${gc.code}`}
                      className="truncate text-sm font-extrabold text-slate-900 hover:text-[#FF5A36] dark:text-white"
                    >
                      {gc.title || gc.restaurantName}
                    </Link>
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold dark:bg-slate-800">
                      {gc.code}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {gc.restaurantName}
                    {gc.perPersonBudgetPaise ? ` • Cap ${formatINR(gc.perPersonBudgetPaise)}/person` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    aria-label="Team headcount"
                    value={headcounts[gc.id] || "4"}
                    onChange={(e) => setHeadcounts((prev) => ({ ...prev, [gc.id]: e.target.value }))}
                    className="w-14 rounded-xl border border-slate-200 px-2 py-1.5 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={cloningId === gc.id}
                    onClick={() => void handleRepeatTeamLunch(gc)}
                    className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-extrabold text-white hover:bg-indigo-500 disabled:opacity-60"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {cloningId === gc.id ? "Cloning..." : "Repeat"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Loading orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-base font-bold text-slate-900 dark:text-white">No orders placed yet</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Explore restaurants nearby to place your first order.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((ord) => {
            const meta = getStatusMeta(ord.status);
            const isLive = ["placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(
              ord.status
            );
            return (
              <div
                key={ord.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xs transition hover:border-[#FF5A36] dark:border-slate-800 dark:bg-slate-900"
              >
                <Link href={`/orders/${ord.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                  <img
                    src={ord.restaurantImage || "/images/rest-spice-route.jpg"}
                    alt={ord.restaurantName || "Kitchen"}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-slate-500 dark:text-slate-400">
                        #{ord.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {isLive ? <Radio className="h-3 w-3" /> : null}
                        {meta.label}
                      </span>
                      {ord.fulfillmentType === "pickup" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <Store className="h-3 w-3" />
                          Pickup {ord.pickupCode}
                        </span>
                      ) : null}
                    </div>
                    <h2 className="mt-1 truncate text-base font-extrabold text-slate-900 dark:text-white">
                      {ord.restaurantName}
                    </h2>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {ord.items?.map((i) => `${i.quantity}× ${i.itemName}`).join(", ")}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDateTime(ord.createdAt)}</p>
                  </div>
                </Link>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setReorderOrderId(ord.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#FF5A36] bg-[#FFF1ED] px-3 py-2 text-xs font-extrabold text-[#FF5A36] transition hover:bg-[#FF5A36] hover:text-white dark:bg-[#2a1714]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Smart Reorder
                  </button>
                  <div className="text-right">
                    <p className="font-mono text-base font-extrabold text-slate-900 dark:text-white">
                      {formatINR(ord.totalPaise + ord.walletUsedPaise)}
                    </p>
                    <p className="text-[11px] font-semibold uppercase text-slate-400">
                      {ord.paymentMethod} • {ord.paymentStatus}
                    </p>
                  </div>
                  <Link href={`/orders/${ord.id}`} className="text-slate-400 hover:text-[#FF5A36]">
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SmartReorderModal orderId={reorderOrderId} onClose={() => setReorderOrderId(null)} />
    </div>
  );
}
