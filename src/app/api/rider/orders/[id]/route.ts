import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import {
  getActiveSessionContext,
  getFullSupabaseOrder,
  sendOrderNotification,
} from "@/lib/supabase/helpers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      action?: "ping_gps" | "pickup_order" | "report_delay" | "arrived_at_gate" | "verify_otp_complete";
      lat?: number;
      lng?: number;
      delayMins?: number;
      delayReason?: string;
      otp?: string;
    };

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const nowIso = new Date().toISOString();

    if (body.action === "ping_gps") {
      const lat = Number(body.lat);
      const lng = Number(body.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return NextResponse.json({ error: "Valid lat and lng required." }, { status: 400 });
      }
      await ctx.supabase
        .from("sb_orders")
        .update({
          rider_lat: lat,
          rider_lng: lng,
          rider_updated_at: nowIso,
          rider_user_id: order.riderUserId || ctx.user.id,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
    }

    if (body.action === "pickup_order") {
      await ctx.supabase
        .from("sb_orders")
        .update({
          status: "out_for_delivery",
          rider_user_id: ctx.user.id,
          rider_name: order.riderName || ctx.user.name,
          rider_phone: order.riderPhone || ctx.user.phone,
          rider_vehicle: order.riderVehicle || "Ather 450X • KA-03-EV-8842",
          rider_lat: body.lat ?? order.restaurantLat ?? 12.9718,
          rider_lng: body.lng ?? order.restaurantLng ?? 77.6412,
          rider_updated_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await ctx.supabase.from("sb_order_events").insert({
        id: makeId("ev"),
        order_id: order.id,
        status: "out_for_delivery",
        title: "Out for Delivery",
        description: `${order.riderName || ctx.user.name} picked up your order and started live GPS sharing.`,
        actor_role: "rider",
      });

      return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
    }

    if (body.action === "report_delay") {
      const extraMins = Math.max(5, Math.min(60, Math.round(body.delayMins || 15)));
      const reason = (body.delayReason || "Heavy Bengaluru traffic on route").trim();
      const baseEtaMs = order.estimatedDeliveryAt
        ? new Date(order.estimatedDeliveryAt).getTime()
        : Date.now() + 15 * 60_000;
      const nextEtaIso = new Date((Number.isFinite(baseEtaMs) ? baseEtaMs : Date.now()) + extraMins * 60_000).toISOString();

      await ctx.supabase
        .from("sb_orders")
        .update({
          rider_delay_reason: reason,
          needs_intervention: true,
          intervention_note: `Rider reported +${extraMins}m delay: ${reason}`,
          estimated_delivery_at: nextEtaIso,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await Promise.all([
        ctx.supabase.from("sb_order_events").insert({
          id: makeId("ev"),
          order_id: order.id,
          status: order.status,
          title: `ETA Updated (+${extraMins} mins)`,
          description: reason,
          actor_role: "rider",
        }),
        ctx.supabase.from("sb_order_messages").insert({
          id: makeId("msg"),
          order_id: order.id,
          sender_role: "rider",
          sender_name: order.riderName || ctx.user.name,
          message: `Quick update: delayed by ~${extraMins} mins due to ${reason}. Keeping your food warm!`,
        }),
        ctx.supabase.from("sb_analytics_events").insert({
          id: makeId("ana"),
          event_type: "late_delivery",
          user_id: order.userId,
          neighborhood: order.restaurantArea || "Bengaluru",
          restaurant_id: order.restaurantId,
          query_text: `#${order.orderNumber}`,
          error_message: reason,
          meta_json: { extraMins },
        }),
        sendOrderNotification(ctx.supabase, {
          userId: order.userId,
          orderId: order.id,
          notifType: "eta_changed",
          title: `Order #${order.orderNumber} ETA shifted +${extraMins}m`,
          body: reason,
        }),
      ]);

      return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
    }

    if (body.action === "arrived_at_gate") {
      const gate = order.deliveryAddress.gateName || order.deliveryAddress.landmark || "your gate";
      await ctx.supabase
        .from("sb_orders")
        .update({
          rider_lat: order.deliveryAddress.lat ?? order.riderLat,
          rider_lng: order.deliveryAddress.lng ?? order.riderLng,
          rider_updated_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await Promise.all([
        ctx.supabase.from("sb_order_events").insert({
          id: makeId("ev"),
          order_id: order.id,
          status: order.status,
          title: "Rider Arrived at Gate",
          description: `${order.riderName || ctx.user.name} reached ${gate}. Share OTP ${order.deliveryOtp}.`,
          actor_role: "rider",
        }),
        ctx.supabase.from("sb_order_messages").insert({
          id: makeId("msg"),
          order_id: order.id,
          sender_role: "rider",
          sender_name: order.riderName || ctx.user.name,
          message: `I have arrived at ${gate}! Please share OTP ${order.deliveryOtp} for handoff.`,
        }),
        sendOrderNotification(ctx.supabase, {
          userId: order.userId,
          orderId: order.id,
          notifType: "rider_arrived",
          title: `Rider arrived for #${order.orderNumber}`,
          body: `At ${gate}. Keep OTP ${order.deliveryOtp} ready.`,
        }),
      ]);

      return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
    }

    if (body.action === "verify_otp_complete") {
      if ((body.otp || "").trim() !== order.deliveryOtp) {
        return NextResponse.json({ error: "Invalid 4-digit delivery OTP." }, { status: 400 });
      }
      await ctx.supabase
        .from("sb_orders")
        .update({
          status: "delivered",
          payment_status: order.paymentMethod === "cod" ? "paid" : order.paymentStatus,
          needs_intervention: false,
          rider_lat: order.deliveryAddress.lat ?? order.riderLat,
          rider_lng: order.deliveryAddress.lng ?? order.riderLng,
          rider_updated_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await ctx.supabase.from("sb_order_events").insert({
        id: makeId("ev"),
        order_id: order.id,
        status: "delivered",
        title: "Delivered with OTP Handoff",
        description: `Verified OTP ${order.deliveryOtp} at doorstep.`,
        actor_role: "rider",
      });

      return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
    }

    return NextResponse.json({ error: "Unsupported rider action." }, { status: 400 });
  } catch (err) {
    console.error("PATCH /api/rider/orders/[id] error:", err);
    return NextResponse.json({ error: "Failed to update delivery." }, { status: 500 });
  }
}
