import { NextResponse } from "next/server";
import { verifyRazorpaySignature } from "@/lib/razorpay";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      orderId?: string;
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    };

    if (!body.orderId || !body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
      return NextResponse.json({ error: "Missing Razorpay verification fields." }, { status: 400 });
    }

    const order = await getFullSupabaseOrder(ctx.supabase, body.orderId);
    if (!order || order.userId !== ctx.user.id) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.razorpayOrderId && order.razorpayOrderId !== body.razorpay_order_id) {
      return NextResponse.json({ error: "Razorpay order ID mismatch." }, { status: 400 });
    }

    const isAuthentic = verifyRazorpaySignature({
      razorpayOrderId: body.razorpay_order_id,
      razorpayPaymentId: body.razorpay_payment_id,
      razorpaySignature: body.razorpay_signature,
    });

    if (!isAuthentic) {
      await ctx.supabase
        .from("sb_orders")
        .update({ payment_status: "failed", updated_at: new Date().toISOString() })
        .eq("id", order.id);
      return NextResponse.json({ error: "Invalid Razorpay cryptographic signature." }, { status: 400 });
    }

    const nowIso = new Date().toISOString();
    const earnedPts = Math.floor(Math.max(0, order.subtotalPaise - order.discountPaise) / 10000);

    await ctx.supabase
      .from("sb_orders")
      .update({
        status: order.status === "pending_payment" ? "placed" : order.status,
        payment_status: "paid",
        razorpay_order_id: body.razorpay_order_id,
        razorpay_payment_id: body.razorpay_payment_id,
        razorpay_signature: body.razorpay_signature,
        updated_at: nowIso,
      })
      .eq("id", order.id);

    if (earnedPts > 0) {
      await ctx.supabase
        .from("sb_profiles")
        .update({ loyalty_points: ctx.user.loyaltyPoints + earnedPts, updated_at: nowIso })
        .eq("id", ctx.user.id);
    }

    if (order.groupCartId) {
      await ctx.supabase
        .from("sb_group_carts")
        .update({ status: "checked_out" })
        .eq("id", order.groupCartId);
    }

    await ctx.supabase.from("sb_order_events").insert({
      id: makeId("ev"),
      order_id: order.id,
      status: "placed",
      title: "Order Placed & Paid",
      description: `Payment verified via Razorpay (${body.razorpay_payment_id}). Sent to kitchen queue.`,
      actor_role: "customer",
    });

    const updated = await getFullSupabaseOrder(ctx.supabase, order.id);
    return NextResponse.json({ verified: true, order: updated });
  } catch (err) {
    console.error("POST /api/payments/razorpay/verify error:", err);
    return NextResponse.json({ error: "Failed to verify payment." }, { status: 500 });
  }
}
