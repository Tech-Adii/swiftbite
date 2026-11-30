import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    return NextResponse.json({ order });
  } catch (err) {
    console.error("GET /api/orders/[id] error:", err);
    return NextResponse.json({ error: "Failed to load order." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as { action?: "cancel" };
    if (body.action !== "cancel") {
      return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
    }

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order || (order.userId !== ctx.user.id && ctx.user.role !== "admin")) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (!["pending_payment", "placed", "accepted"].includes(order.status)) {
      return NextResponse.json(
        { error: "Orders already being prepared cannot be cancelled directly." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const paidOnline = order.paymentStatus === "paid" ? order.totalPaise : 0;
    const refundAmount = order.walletUsedPaise + paidOnline;

    await ctx.supabase
      .from("sb_orders")
      .update({
        status: "cancelled",
        payment_status: refundAmount > 0 ? "refunded" : order.paymentStatus,
        updated_at: nowIso,
      })
      .eq("id", order.id);

    if (refundAmount > 0) {
      await ctx.supabase
        .from("sb_profiles")
        .update({ wallet_balance_paise: ctx.user.walletBalancePaise + refundAmount, updated_at: nowIso })
        .eq("id", order.userId);
      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: order.userId,
        type: "refund",
        amount_paise: refundAmount,
        description: `Instant refund for cancelled order #${order.orderNumber}`,
        reference_id: order.id,
      });
    }

    await ctx.supabase.from("sb_order_events").insert({
      id: makeId("ev"),
      order_id: order.id,
      status: "cancelled",
      title: "Order Cancelled",
      description: "Cancelled by customer — eligible payment refunded to SwiftWallet.",
      actor_role: "customer",
    });

    return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("PATCH /api/orders/[id] error:", err);
    return NextResponse.json({ error: "Failed to update order." }, { status: 500 });
  }
}
