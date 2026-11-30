"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Bell,
  Bike,
  CheckCircle2,
  ChefHat,
  Clock,
  FileText,
  MapPin,
  MessageSquare,
  Phone,
  Radio,
  Send,
  Star,
  Store,
  X,
  XCircle,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { LiveRouteMap } from "@/components/maps/LiveRouteMap";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR, formatTimeOnly, getStatusMeta, ORDER_STATUS_STEPS } from "@/lib/format";
import { t } from "@/lib/i18n";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Order } from "@/lib/types";

export function LiveOrderTracker({ initialOrder }: { initialOrder: Order }) {
  const { locale, refreshSession, showToast } = useApp();
  const [order, setOrder] = useState<Order>(initialOrder);
  const [routeCoords, setRouteCoords] = useState<Array<[number, number]> | undefined>(undefined);
  const [msgText, setMsgText] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showInvoice, setShowInvoice] = useState(false);
  const [showReview, setShowReview] = useState(false);

  const [foodRating, setFoodRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    const es = new EventSource(`/api/orders/${initialOrder.id}/stream`);
    es.onmessage = (evt) => {
      try {
        const parsed = JSON.parse(evt.data) as { order?: Order };
        if (parsed.order) setOrder(parsed.order);
      } catch {
        // ignore parse glitch
      }
    };

    let sbChannel: ReturnType<ReturnType<typeof createSupabaseBrowserClient>["channel"]> | null = null;
    try {
      const supabase = createSupabaseBrowserClient();
      sbChannel = supabase
        .channel(`order-live-${initialOrder.id}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "sb_orders", filter: `id=eq.${initialOrder.id}` },
          async () => {
            const res = await fetch(`/api/orders/${initialOrder.id}`, { cache: "no-store" });
            if (res.ok) {
              const d = await res.json();
              if (d.order) setOrder(d.order);
            }
          }
        )
        .subscribe();
    } catch {
      // fallback to SSE
    }

    return () => {
      es.close();
      if (sbChannel) {
        try {
          void createSupabaseBrowserClient().removeChannel(sbChannel);
        } catch {
          // ignore
        }
      }
    };
  }, [initialOrder.id]);

  const kLat = order.restaurantLat || 12.9718;
  const kLng = order.restaurantLng || 77.6412;
  const dLat = order.deliveryAddress?.lat || 12.9756;
  const dLng = order.deliveryAddress?.lng || 77.6484;

  const isTerminal = ["delivered", "cancelled", "rejected"].includes(order.status);
  const isTrackingActive = ["accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(
    order.status
  );

  useEffect(() => {
    if (!isTrackingActive) return;
    fetch(`/api/geo?action=route&kLat=${kLat}&kLng=${kLng}&dLat=${dLat}&dLng=${dLng}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.route?.geometry && Array.isArray(d.route.geometry)) {
          setRouteCoords(d.route.geometry);
        }
      })
      .catch(() => {});
  }, [isTrackingActive, kLat, kLng, dLat, dLng]);

  const meta = getStatusMeta(order.status);

  const handleCancelOrder = async () => {
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setOrder(data.order);
        await refreshSession();
        showToast("Order cancelled and eligible funds refunded to SwiftWallet", "info");
      } else {
        showToast(data.error || "Cannot cancel order", "error");
      }
    } finally {
      setCancelling(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setSendingMsg(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: msgText }),
      });
      const data = await res.json();
      if (res.ok && data.order) {
        setOrder(data.order);
        setMsgText("");
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await fetch(`/api/orders/${order.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ foodRating, deliveryRating, comment: reviewComment }),
      });
      const data = await res.json();
      if (res.ok) {
        setOrder(data.order);
        setShowReview(false);
        showToast("Thanks for rating your order!", "success");
      } else {
        showToast(data.error || "Failed to submit review", "error");
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const canCancel = ["pending_payment", "placed", "accepted"].includes(order.status);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-mono text-sm font-extrabold text-slate-900 dark:text-white">
              Order #{order.orderNumber}
            </span>
            <span className={`rounded-full border px-3 py-0.5 text-xs font-extrabold ${meta.badgeClass}`}>
              {meta.label}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {order.fulfillmentType === "pickup" ? "Self Pickup" : "Door Delivery"} • {order.paymentMethod} • {order.paymentStatus}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{order.restaurantName}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Placed {formatDateTime(order.createdAt)}
            {order.scheduledFor ? ` • Scheduled for ${order.scheduledFor}` : ""}
            {order.roadDistanceKm ? ` • ${order.roadDistanceKm} km route (~${order.roadDurationMins}m)` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/profile"
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Bell className="h-3.5 w-3.5 text-[#FF5A36]" />
            Alert Settings
          </Link>

          {canCancel ? (
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void handleCancelOrder()}
              className="flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <XCircle className="h-3.5 w-3.5" />
              {cancelling ? "Cancelling..." : "Cancel & Refund"}
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setShowInvoice(true)}
            className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <FileText className="h-3.5 w-3.5" />
            GST Invoice
          </button>

          {order.status === "delivered" && !order.hasReview ? (
            <button
              type="button"
              onClick={() => setShowReview(true)}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-700"
            >
              <Star className="h-3.5 w-3.5" />
              Rate Order
            </button>
          ) : null}
        </div>
      </div>

      {order.riderDelayReason && !isTerminal ? (
        <div className="flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-extrabold">Delivery Delay Reported by Rider</p>
            <p>{order.riderDelayReason} — Support intervention has been notified.</p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          {/* OpenFreeMap Live Tracking / Pickup Entrance Pin */}
          <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                {order.fulfillmentType === "pickup" ? (
                  <Store className="h-4 w-4 text-emerald-600" />
                ) : (
                  <Bike className="h-4 w-4 text-emerald-600" />
                )}
                <span>
                  {order.fulfillmentType === "pickup" ? t(locale, "pickupCounter") : t(locale, "liveTelemetry")}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {order.fulfillmentType === "pickup" ? (
                  <span className="rounded-xl bg-emerald-50 px-3 py-1 font-mono text-xs font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    {t(locale, "pickupCodeLabel")}: {order.pickupCode}
                  </span>
                ) : (
                  <span className="rounded-xl bg-[#FFF1ED] px-3 py-1 font-mono text-xs font-extrabold text-[#FF5A36] dark:bg-[#2a1714]">
                    {t(locale, "deliveryOtp")}: {order.deliveryOtp}
                  </span>
                )}
                {order.estimatedDeliveryAt && !isTerminal ? (
                  <span className="flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <Clock className="h-3.5 w-3.5 text-emerald-600" />
                    ETA {formatTimeOnly(order.estimatedDeliveryAt)}
                  </span>
                ) : null}
              </div>
            </div>

            {isTrackingActive ? (
              <div className="relative">
                <LiveRouteMap
                  kitchenLat={kLat}
                  kitchenLng={kLng}
                  kitchenLabel={order.restaurantName || "Kitchen"}
                  dropLat={dLat}
                  dropLng={dLng}
                  dropLabel={
                    order.deliveryAddress?.gateName
                      ? `${order.deliveryAddress.label || "Drop"} (${order.deliveryAddress.gateName})`
                      : order.deliveryAddress?.label || "Dropoff"
                  }
                  riderLat={order.riderLat}
                  riderLng={order.riderLng}
                  riderLabel={order.riderName || "Delivery Rider"}
                  showRider={order.fulfillmentType !== "pickup" && isTrackingActive}
                  routeCoords={routeCoords}
                  heightClass="h-64"
                />
                {order.fulfillmentType !== "pickup" ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50 px-5 py-2.5 text-[11px] dark:border-slate-800 dark:bg-slate-800/70">
                    <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
                      <Radio className="h-3.5 w-3.5 animate-pulse" />
                      Live Rider GPS limited to active order
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300">
                      {t(locale, "positionUpdated")}:{" "}
                      {order.riderUpdatedAt
                        ? formatTimeOnly(order.riderUpdatedAt)
                        : formatTimeOnly(order.updatedAt)}
                    </span>
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="bg-slate-50 p-6 text-center text-xs dark:bg-slate-800/40">
                {order.status === "delivered" ? (
                  <p className="font-bold text-emerald-700 dark:text-emerald-300">
                    Order completed — live rider GPS tracking automatically ended for privacy.
                  </p>
                ) : order.status === "placed" ? (
                  <p className="font-semibold text-slate-600 dark:text-slate-300">
                    Waiting for kitchen acceptance — live map activates once kitchen accepts your order.
                  </p>
                ) : (
                  <p className="font-semibold text-slate-500">Order {meta.label}.</p>
                )}
              </div>
            )}

            {order.riderName && order.fulfillmentType !== "pickup" ? (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                    {order.riderName.slice(0, 1)}
                  </span>
                  <div>
                    <p className="font-extrabold text-slate-900 dark:text-white">{order.riderName}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{order.riderVehicle}</p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 font-mono font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <Phone className="h-3.5 w-3.5 text-emerald-600" />
                  {order.riderPhone}
                </span>
              </div>
            ) : null}
          </div>

          {/* 6-Stage Progress Stepper */}
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">{t(locale, "orderProgress")}</h2>
            <div className="space-y-3">
              {ORDER_STATUS_STEPS.map((st, idx) => {
                const done = meta.stepIndex >= idx;
                const current = meta.stepIndex === idx;
                return (
                  <div key={st.status} className="flex items-start gap-3">
                    <span
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold transition ${
                        done
                          ? "bg-emerald-600 text-white"
                          : "border border-slate-300 bg-slate-50 text-slate-400 dark:border-slate-700 dark:bg-slate-800"
                      } ${current ? "ring-4 ring-emerald-100 dark:ring-emerald-950" : ""}`}
                    >
                      {done ? <CheckCircle2 className="h-3.5 w-3.5" /> : idx + 1}
                    </span>
                    <div>
                      <p
                        className={`text-xs font-extrabold ${
                          done ? "text-slate-900 dark:text-white" : "text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {st.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{st.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Live Rider Chat */}
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
              <MessageSquare className="h-4 w-4 text-[#FF5A36]" />
              Live Order Chat
            </h2>

            <div className="max-h-56 space-y-2.5 overflow-y-auto rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800/70">
              {(order.messages || []).length === 0 ? (
                <p className="text-center text-xs text-slate-400">
                  Send a quick note to your delivery rider or kitchen.
                </p>
              ) : (
                order.messages?.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.senderRole === "customer" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                        m.senderRole === "customer"
                          ? "bg-[#FF5A36] text-white"
                          : m.senderRole === "system"
                          ? "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                          : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      <p className="text-[10px] font-bold opacity-75">{m.senderName}</p>
                      <p className="mt-0.5">{m.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                type="text"
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Ask rider for ETA or gate instructions..."
                className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-[#FF5A36] dark:bg-white dark:text-slate-900"
              >
                <Send className="h-3.5 w-3.5" />
                Send
              </button>
            </form>
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6 lg:col-span-5">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <ChefHat className="h-4 w-4 text-[#FF5A36]" />
                Items & Bill
              </h2>
              <Link
                href={`/restaurants/${order.restaurantSlug || order.restaurantId}`}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#FF5A36] hover:underline"
              >
                <Store className="h-3.5 w-3.5" />
                Visit Kitchen
              </Link>
            </div>

            <div className="space-y-2.5 border-b border-slate-100 pb-4 dark:border-slate-800">
              {order.items?.map((it) => (
                <div key={it.id} className="flex items-start justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <DietaryBadge tag={it.dietaryTag} />
                      <span className="font-bold text-slate-900 dark:text-white">
                        {it.quantity}× {it.itemName}
                      </span>
                    </div>
                    {it.selectedModifiers.length > 0 ? (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {it.selectedModifiers.map((m) => m.optionName).join(", ")}
                      </p>
                    ) : null}
                  </div>
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {formatINR(it.totalPaise)}
                  </span>
                </div>
              ))}
            </div>

            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Subtotal</span>
                <span className="font-mono">{formatINR(order.subtotalPaise)}</span>
              </div>
              {order.discountPaise > 0 ? (
                <div className="flex justify-between font-bold text-emerald-600">
                  <span>Promo ({order.promoCode})</span>
                  <span className="font-mono">-{formatINR(order.discountPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Delivery & Platform Fee</span>
                <span className="font-mono">
                  {formatINR(order.deliveryFeePaise + order.platformFeePaise)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>GST (5%)</span>
                <span className="font-mono">{formatINR(order.gstPaise)}</span>
              </div>
              {order.tipPaise > 0 ? (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Rider Tip</span>
                  <span className="font-mono">{formatINR(order.tipPaise)}</span>
                </div>
              ) : null}
              {order.walletUsedPaise > 0 ? (
                <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                  <span>SwiftWallet Paid</span>
                  <span className="font-mono">-{formatINR(order.walletUsedPaise)}</span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-sm font-extrabold text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Net Paid ({order.paymentMethod.toUpperCase()})</span>
                <span className="font-mono">{formatINR(order.totalPaise)}</span>
              </div>
              {order.razorpayPaymentId ? (
                <p className="pt-1 font-mono text-[10px] text-slate-400">
                  Razorpay Payment ID: {order.razorpayPaymentId}
                </p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
              <MapPin className="h-4 w-4 text-[#FF5A36]" />
              {order.fulfillmentType === "pickup" ? "Kitchen Pickup Counter" : "Delivery Address"}
            </h3>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {order.deliveryAddress.line1}
              {order.deliveryAddress.gateName ? ` • ${order.deliveryAddress.gateName}` : ""}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {order.deliveryAddress.city} — {order.deliveryAddress.pincode}
            </p>
            {order.deliveryInstructions ? (
              <p className="rounded-xl bg-slate-50 p-2.5 text-[11px] italic text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Note: &ldquo;{order.deliveryInstructions}&rdquo;
              </p>
            ) : null}
          </div>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Activity Audit Log</h3>
            <div className="space-y-2.5">
              {(order.events || []).map((ev) => (
                <div key={ev.id} className="border-l-2 border-emerald-500 pl-3 text-xs">
                  <p className="font-bold text-slate-900 dark:text-white">{ev.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{ev.description}</p>
                  <p className="text-[10px] text-slate-400">{formatDateTime(ev.createdAt)}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {showInvoice ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white">SwiftBite GST Tax Invoice</h3>
                <p className="font-mono text-xs text-slate-500 dark:text-slate-400">#{order.orderNumber}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowInvoice(false)}
                className="rounded-full p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs text-slate-700 dark:text-slate-300">
              <p>
                <span className="font-bold">Kitchen:</span> {order.restaurantName}
              </p>
              <p>
                <span className="font-bold">Mode:</span>{" "}
                {order.fulfillmentType === "pickup" ? `Self Pickup (${order.pickupCode})` : "Doorstep Delivery"}
              </p>
              <p>
                <span className="font-bold">Date:</span> {formatDateTime(order.createdAt)}
              </p>
              <p>
                <span className="font-bold">Payment Status:</span> {order.paymentStatus.toUpperCase()}
              </p>
              <div className="space-y-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                {order.items?.map((it) => (
                  <div key={it.id} className="flex justify-between">
                    <span>
                      {it.quantity}× {it.itemName}
                    </span>
                    <span className="font-mono">{formatINR(it.totalPaise)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                <span>Grand Total (incl. 5% GST)</span>
                <span className="font-mono">{formatINR(order.totalPaise + order.walletUsedPaise)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-[#FF5A36]"
            >
              Print / Save PDF Invoice
            </button>
          </div>
        </div>
      ) : null}

      {showReview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md space-y-4 rounded-3xl bg-white p-6 shadow-2xl dark:border dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Rate Your Order</h3>
              <button type="button" onClick={() => setShowReview(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Food Quality
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setFoodRating(n)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      foodRating >= n
                        ? "border-amber-400 bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                        : "border-slate-200 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
                Delivery Experience
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setDeliveryRating(n)}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                      deliveryRating >= n
                        ? "border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {n}★
                  </button>
                ))}
              </div>
            </div>

            <textarea
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Tell others how the food tasted..."
              className="w-full rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <button
              type="submit"
              disabled={submittingReview}
              className="w-full rounded-2xl bg-[#FF5A36] py-3 text-sm font-extrabold text-white hover:bg-[#E64827]"
            >
              {submittingReview ? "Submitting..." : "Submit Verified Review"}
            </button>
          </form>
        </div>
      ) : null}
    </motion.div>
  );
}
