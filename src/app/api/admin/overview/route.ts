import { NextResponse } from "next/server";
import { getRazorpayConfig } from "@/lib/razorpay";
import {
  getActiveSessionContext,
  mapSbOrder,
  mapSbPromo,
  mapSbRestaurant,
} from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const [{ data: restRows }, { data: promoRows }, { data: orderRows }, { count: userCount }, { data: analyticsRows }] =
      await Promise.all([
        ctx.supabase.from("sb_restaurants").select("*").order("rating", { ascending: false }),
        ctx.supabase.from("sb_promo_codes").select("*").order("used_count", { ascending: false }),
        ctx.supabase
          .from("sb_orders")
          .select("*, sb_restaurants(name, slug, cover_image, area, commission_bps)")
          .order("created_at", { ascending: false })
          .limit(60),
        ctx.supabase.from("sb_profiles").select("id", { count: "exact", head: true }),
        ctx.supabase
          .from("sb_analytics_events")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(120),
      ]);

    const restaurants = (restRows || []).map((r) => mapSbRestaurant(r as Record<string, unknown>));
    const promos = (promoRows || []).map((p) => mapSbPromo(p as Record<string, unknown>));
    const orders = (orderRows || []).map((o) => mapSbOrder(o as Record<string, unknown>));

    const paidOrActive = orders.filter(
      (o) => !["cancelled", "rejected", "pending_payment"].includes(o.status)
    );
    const gmvPaise = paidOrActive.reduce((s, o) => s + o.totalPaise + o.walletUsedPaise, 0);

    let netCommissionPaise = 0;
    for (const row of orderRows || []) {
      const status = String(row.status);
      if (!["cancelled", "rejected", "pending_payment"].includes(status)) {
        const sub = Number(row.subtotal_paise || 0);
        const restJoin = row.sb_restaurants as { commission_bps?: number } | null;
        const bps = Number(restJoin?.commission_bps || 1800);
        netCommissionPaise += Math.round((sub * bps) / 10000) + Number(row.platform_fee_paise || 0);
      }
    }

    const restaurantRevenueMap = new Map<string, { name: string; gmvPaise: number; orders: number }>();
    for (const o of paidOrActive) {
      const name = o.restaurantName || "Kitchen";
      const cur = restaurantRevenueMap.get(name) || { name, gmvPaise: 0, orders: 0 };
      cur.gmvPaise += o.subtotalPaise;
      cur.orders += 1;
      restaurantRevenueMap.set(name, cur);
    }

    const nowMs = Date.now();
    const interventionOrders = orders.filter((o) => {
      if (["delivered", "cancelled", "rejected", "pending_payment"].includes(o.status)) return false;
      const pastEta = o.estimatedDeliveryAt ? new Date(o.estimatedDeliveryAt).getTime() < nowMs : false;
      return o.needsIntervention || pastEta;
    });

    const events = analyticsRows || [];
    const zeroResultSearches = events.filter((e) => e.event_type === "zero_result_search");
    const checkoutFailures = events.filter((e) => e.event_type === "checkout_failure");
    const lateDeliveries = events.filter((e) => e.event_type === "late_delivery");

    const rzCfg = getRazorpayConfig();
    const razorpayPayments = orders
      .filter((o) => o.paymentMethod === "razorpay")
      .slice(0, 15)
      .map((o) => ({
        orderId: o.id,
        orderNumber: o.orderNumber,
        amountPaise: o.totalPaise,
        paymentStatus: o.paymentStatus,
        razorpayOrderId: o.razorpayOrderId,
        razorpayPaymentId: o.razorpayPaymentId,
        createdAt: o.createdAt,
      }));

    return NextResponse.json({
      kpis: {
        gmvPaise,
        netCommissionPaise,
        totalOrders: orders.length,
        activeOrders: orders.filter((o) =>
          ["placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(o.status)
        ).length,
        pendingRestaurants: restaurants.filter((r) => r.status === "pending").length,
        totalUsers: Number(userCount || 0),
        interventionCount: interventionOrders.length,
      },
      restaurants,
      promos,
      orders,
      interventionOrders,
      frictionMetrics: {
        zeroResultCount: zeroResultSearches.length,
        checkoutFailureCount: checkoutFailures.length,
        lateDeliveryCount: lateDeliveries.length,
        recentEvents: events.slice(0, 20).map((e) => ({
          id: String(e.id),
          eventType: String(e.event_type),
          neighborhood: String(e.neighborhood || ""),
          queryText: String(e.query_text || ""),
          errorMessage: String(e.error_message || ""),
          createdAt: String(e.created_at),
        })),
      },
      topRestaurants: Array.from(restaurantRevenueMap.values()).sort((a, b) => b.gmvPaise - a.gmvPaise),
      razorpayStatus: {
        configured: rzCfg.isLiveTestMode,
        source: rzCfg.source,
        maskedKeyId: rzCfg.isLiveTestMode
          ? `${rzCfg.keyId.slice(0, 12)}...${rzCfg.keyId.slice(-4)}`
          : "Not configured — paste keys in razorpay-keys.json",
        transactions: razorpayPayments,
      },
    });
  } catch (err) {
    console.error("GET /api/admin/overview error:", err);
    return NextResponse.json({ error: "Failed to load admin overview." }, { status: 500 });
  }
}
