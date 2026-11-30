"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Bike,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { LiveRouteMap } from "@/components/maps/LiveRouteMap";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR, formatTimeOnly, getStatusMeta } from "@/lib/format";
import type { Order } from "@/lib/types";

export default function RiderDashboardPage() {
  const { user, setIsAuthModalOpen, showToast } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);

  const [delayMins, setDelayMins] = useState("15");
  const [delayReason, setDelayReason] = useState("Heavy Outer Ring Road traffic near signal");
  const [otpInput, setOtpInput] = useState("");
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]> | undefined>(undefined);

  const loadQueue = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    const res = await fetch("/api/rider/orders", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      const deliveryQueue: Order[] = (data.orders || []).filter(
        (o: Order) => o.fulfillmentType !== "pickup"
      );
      setOrders(deliveryQueue);
      if (deliveryQueue.length > 0 && !selectedOrderId) {
        setSelectedOrderId(deliveryQueue[0].id);
      }
    }
    setLoading(false);
  }, [user, selectedOrderId]);

  useEffect(() => {
    void loadQueue();
    if (!user) return;
    const timer = setInterval(() => void loadQueue(), 6000);
    return () => clearInterval(timer);
  }, [user, loadQueue]);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) || orders[0] || null;

  useEffect(() => {
    if (!activeOrder) return;
    const kLat = activeOrder.restaurantLat || 12.9718;
    const kLng = activeOrder.restaurantLng || 77.6412;
    const dLat = activeOrder.deliveryAddress?.lat || 12.9756;
    const dLng = activeOrder.deliveryAddress?.lng || 77.6484;
    fetch(`/api/geo?action=route&kLat=${kLat}&kLng=${kLng}&dLat=${dLat}&dLng=${dLng}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.route?.geometry && Array.isArray(d.route.geometry)) {
          setRouteCoords(d.route.geometry);
        } else {
          setRouteCoords(undefined);
        }
      })
      .catch(() => setRouteCoords(undefined));
  }, [activeOrder?.id, activeOrder?.restaurantLat, activeOrder?.restaurantLng, activeOrder?.deliveryAddress?.lat, activeOrder?.deliveryAddress?.lng]);

  const runRiderAction = async (
    orderId: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    setBusyAction(true);
    try {
      const res = await fetch(`/api/rider/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Failed to update delivery status", "error");
        return;
      }
      showToast(successMsg, "success");
      setOtpInput("");
      await loadQueue();
    } finally {
      setBusyAction(false);
    }
  };

  const handleBrowserGpsPing = (order: Order) => {
    const kLat = order.restaurantLat || 12.9718;
    const kLng = order.restaurantLng || 77.6412;
    const dLat = order.deliveryAddress?.lat || 12.9756;
    const dLng = order.deliveryAddress?.lng || 77.6484;
    const fallbackMidLat = Number(((order.riderLat ?? kLat) * 0.6 + dLat * 0.4).toFixed(5));
    const fallbackMidLng = Number(((order.riderLng ?? kLng) * 0.6 + dLng * 0.4).toFixed(5));

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          void runRiderAction(
            order.id,
            { action: "ping_gps", lat: pos.coords.latitude, lng: pos.coords.longitude },
            "Broadcasted live device GPS to customer tracker"
          );
        },
        () => {
          void runRiderAction(
            order.id,
            { action: "ping_gps", lat: fallbackMidLat, lng: fallbackMidLng },
            "Updated rider corridor GPS telemetry"
          );
        },
        { timeout: 3500 }
      );
    } else {
      void runRiderAction(
        order.id,
        { action: "ping_gps", lat: fallbackMidLat, lng: fallbackMidLng },
        "Updated rider corridor GPS telemetry"
      );
    }
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Bike className="h-7 w-7" />
        </span>
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
          Rider Dispatch & GPS Console
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to inspect active pickup & dropoff directions, gate instructions, delay reports, and OTP handoffs.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="rounded-2xl bg-[#FF5A36] px-6 py-3 text-sm font-extrabold text-white hover:bg-[#E64827]"
        >
          Sign In as Rider
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <Bike className="h-3.5 w-3.5" />
            Rider Delivery Console
          </span>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            Active Dispatch Queue ({orders.length})
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pickup & gate directions, live GPS broadcast, delay escalation, and 4-digit OTP handoff.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadQueue()}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh Queue
        </button>
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Loading dispatch queue...
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-12 text-center space-y-2 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-base font-bold text-slate-900 dark:text-white">No active delivery orders in queue</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Orders accepted by kitchens appear here automatically for rider dispatch.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Queue List */}
          <div className="space-y-3 lg:col-span-4">
            {orders.map((ord) => {
              const meta = getStatusMeta(ord.status);
              const selected = activeOrder?.id === ord.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => setSelectedOrderId(ord.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    selected
                      ? "border-[#FF5A36] bg-[#FFF1ED]/50 ring-2 ring-[#FF5A36]/20 dark:bg-[#2a1714]"
                      : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      #{ord.orderNumber}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
                    {ord.restaurantName}
                  </p>
                  <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                    Drop: {ord.deliveryAddress.line1}
                    {ord.deliveryAddress.gateName ? ` (${ord.deliveryAddress.gateName})` : ""}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    <span>{ord.roadDistanceKm ? `${ord.roadDistanceKm} km` : "Bengaluru route"}</span>
                    <span>{formatINR(ord.totalPaise + ord.walletUsedPaise)}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right Selected Order Workspace */}
          {activeOrder ? (
            <div className="space-y-5 lg:col-span-8">
              <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Navigation className="h-4 w-4 text-[#FF5A36]" />
                    <span>
                      Pickup & Dropoff Map — #{activeOrder.orderNumber}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    Last GPS:{" "}
                    {activeOrder.riderUpdatedAt
                      ? formatTimeOnly(activeOrder.riderUpdatedAt)
                      : "Pending pickup"}
                  </span>
                </div>

                <LiveRouteMap
                  kitchenLat={activeOrder.restaurantLat || 12.9718}
                  kitchenLng={activeOrder.restaurantLng || 77.6412}
                  kitchenLabel={`Pickup: ${activeOrder.restaurantName || "Kitchen"}`}
                  dropLat={activeOrder.deliveryAddress?.lat || 12.9756}
                  dropLng={activeOrder.deliveryAddress?.lng || 77.6484}
                  dropLabel={`Drop: ${activeOrder.deliveryAddress.gateName || activeOrder.deliveryAddress.label || "Customer"}`}
                  riderLat={activeOrder.riderLat}
                  riderLng={activeOrder.riderLng}
                  riderLabel={activeOrder.riderName || user.name}
                  showRider={true}
                  routeCoords={routeCoords}
                  heightClass="h-64"
                />

                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  <div className="space-y-1 rounded-2xl bg-slate-50 p-3.5 text-xs dark:bg-slate-800">
                    <p className="font-extrabold uppercase tracking-wider text-[#FF5A36]">
                      1. Kitchen Pickup
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white">{activeOrder.restaurantName}</p>
                    <p className="text-slate-600 dark:text-slate-300">
                      {activeOrder.restaurantArea || "Indiranagar"}, Bengaluru
                    </p>
                    <p className="pt-1 text-[11px] text-slate-500">
                      Items: {(activeOrder.items || []).map((i) => `${i.quantity}× ${i.itemName}`).join(", ")}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-2xl bg-emerald-50/70 p-3.5 text-xs dark:bg-emerald-950/30">
                    <p className="font-extrabold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                      2. Customer Gate & Dropoff
                    </p>
                    <p className="font-bold text-slate-900 dark:text-white">
                      {activeOrder.deliveryAddress.line1}
                    </p>
                    <p className="font-semibold text-emerald-800 dark:text-emerald-200">
                      <MapPin className="mr-1 inline h-3.5 w-3.5" />
                      Gate: {activeOrder.deliveryAddress.gateName || "Main Security Gate"}
                    </p>
                    {activeOrder.deliveryInstructions ? (
                      <p className="rounded-lg bg-white/80 p-2 text-[11px] font-semibold text-slate-700 dark:bg-slate-900/70 dark:text-slate-200">
                        Instructions: {activeOrder.deliveryInstructions}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>

              {/* Action Controls */}
              <div className="grid gap-5 md:grid-cols-2">
                {/* Dispatch & GPS Card */}
                <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    <Radio className="h-4 w-4 text-emerald-600" />
                    Live Trip Controls
                  </h2>

                  <div className="grid gap-2">
                    {activeOrder.status !== "out_for_delivery" ? (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void runRiderAction(
                            activeOrder.id,
                            { action: "pickup_order" },
                            "Picked up! Order is Out for Delivery."
                          )
                        }
                        className="w-full rounded-xl bg-[#FF5A36] py-2.5 text-xs font-extrabold text-white hover:bg-[#E64827] disabled:opacity-60"
                      >
                        Confirm Pickup & Start Trip
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleBrowserGpsPing(activeOrder)}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-bold text-slate-800 hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                    >
                      <LocateFixed className="h-4 w-4 text-emerald-600" />
                      Broadcast Live GPS Ping
                    </button>

                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void runRiderAction(
                          activeOrder.id,
                          { action: "arrived_at_gate" },
                          "Customer notified of gate arrival!"
                        )
                      }
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      Arrived at Gate (Notify Customer)
                    </button>
                  </div>

                  {/* Report Delay */}
                  <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Report Delivery Delay (Escalates to Admin)
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={delayMins}
                        onChange={(e) => setDelayMins(e.target.value)}
                        className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 font-mono text-xs font-bold dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <input
                        type="text"
                        value={delayReason}
                        onChange={(e) => setDelayReason(e.target.value)}
                        placeholder="Delay reason..."
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void runRiderAction(
                          activeOrder.id,
                          {
                            action: "report_delay",
                            delayMins: Number(delayMins) || 15,
                            delayReason,
                          },
                          "Delay reported — Customer ETA updated & Ops notified"
                        )
                      }
                      className="w-full rounded-xl border border-amber-300 bg-amber-50 py-2 text-xs font-extrabold text-amber-900 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      Send Delay Alert (+{delayMins}m)
                    </button>
                  </div>
                </div>

                {/* OTP Handoff Card */}
                <div className="flex flex-col justify-between space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="space-y-3">
                    <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                      <ShieldCheck className="h-4 w-4 text-[#FF5A36]" />
                      4-Digit OTP Customer Handoff
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Collect the 4-digit OTP from the customer at their gate to complete the delivery and close live GPS tracking.
                    </p>
                    <p className="rounded-xl bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      Test / Reference Customer OTP:{" "}
                      <strong className="text-slate-900 dark:text-white">{activeOrder.deliveryOtp}</strong>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Placed: {formatDateTime(activeOrder.createdAt)} • Collect on delivery:{" "}
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {activeOrder.paymentMethod === "cod" ? formatINR(activeOrder.totalPaise) : "Prepaid ₹0"}
                      </strong>
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={4}
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value)}
                        placeholder={`Enter OTP (${activeOrder.deliveryOtp})`}
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-center font-mono text-sm font-extrabold tracking-widest dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() =>
                          void runRiderAction(
                            activeOrder.id,
                            { action: "verify_otp_complete", otp: otpInput || activeOrder.deliveryOtp },
                            `Order #${activeOrder.orderNumber} Delivered!`
                          )
                        }
                        className="rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-emerald-600 dark:bg-emerald-600"
                      >
                        Complete Handoff
                      </button>
                    </div>
                    {activeOrder.riderPhone ? (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                        <Phone className="h-3 w-3 text-emerald-600" />
                        Assigned Rider Contact: {activeOrder.riderPhone}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
