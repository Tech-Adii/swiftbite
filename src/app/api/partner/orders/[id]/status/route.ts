import { NextResponse } from "next/server";
import { makeId, PARTNER_STATUS_TRANSITIONS } from "@/lib/server-helpers";
import {
  getActiveSessionContext,
  getFullSupabaseOrder,
  sendOrderNotification,
} from "@/lib/supabase/helpers";
import type { OrderStatus } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as { status?: OrderStatus; otp?: string };
    const nextStatus = body.status;
    if (!nextStatus) return NextResponse.json({ error: "Target status is required." }, { status: 400 });

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    // For self-pickup orders, partner can complete directly from ready_for_pickup -> delivered via pickupCode or OTP
    const isPickupComplete =
      order.fulfillmentType === "pickup" &&
      order.status === "ready_for_pickup" &&
      nextStatus === "delivered";

    const allowed = PARTNER_STATUS_TRANSITIONS[order.status] || [];
    if (!allowed.includes(nextStatus) && !isPickupComplete) {
      return NextResponse.json(
        { error: `Invalid transition from '${order.status}' to '${nextStatus}'.` },
        { status: 400 }
      );
    }

    if (nextStatus === "delivered") {
      const provided = (body.otp || "").trim().toUpperCase();
      const validOtp = provided === order.deliveryOtp;
      const validPickup = Boolean(order.pickupCode && provided === order.pickupCode.toUpperCase());
      if (!validOtp && !validPickup) {
        return NextResponse.json(
          { error: order.fulfillmentType === "pickup" ? "Invalid pickup code or OTP." : "Invalid 4-digit delivery OTP." },
          { status: 400 }
        );
      }
    }

    const nowIso = new Date().toISOString();
    const updatePayload: Record<string, unknown> = {
      status: nextStatus,
      updated_at: nowIso,
    };
    if (nextStatus === "accepted" && order.fulfillmentType === "delivery" && !order.riderName) {
      updatePayload.rider_name = "Karthik Gowda";
      updatePayload.rider_phone = "+91 97410 88221";
      updatePayload.rider_vehicle = "Ather 450X • KA-03-EV-8842";
      updatePayload.rider_updated_at = nowIso;
    }

    await ctx.supabase.from("sb_orders").update(updatePayload).eq("id", order.id);
    await ctx.supabase.from("sb_order_events").insert({
      id: makeId("ev"),
      order_id: order.id,
      status: nextStatus,
      title: `Order ${nextStatus.replace(/_/g, " ")}`,
      description:
        order.fulfillmentType === "pickup" && nextStatus === "ready_for_pickup"
          ? `Ready for pickup! Show collection code ${order.pickupCode} at counter.`
          : "Updated by restaurant kitchen.",
      actor_role: "restaurant_owner",
    });

    if (nextStatus === "accepted") {
      await sendOrderNotification(ctx.supabase, {
        userId: order.userId,
        orderId: order.id,
        notifType: "kitchen_accepted",
        title: `${order.restaurantName || "Kitchen"} accepted #${order.orderNumber}`,
        body:
          order.fulfillmentType === "pickup"
            ? `Preparing for pickup! Collection code: ${order.pickupCode}.`
            : "Your meal is being prepared fresh.",
      });
    }

    return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("PATCH /api/partner/orders/[id]/status error:", err);
    return NextResponse.json({ error: "Failed to update order status." }, { status: 500 });
  }
}
