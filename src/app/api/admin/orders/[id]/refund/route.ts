import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });
    if (["cancelled", "rejected"].includes(order.status)) {
      return NextResponse.json({ error: "Order is already cancelled/refunded." }, { status: 400 });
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
      const { data: customerProf } = await ctx.supabase
        .from("sb_profiles")
        .select("wallet_balance_paise")
        .eq("id", order.userId)
        .maybeSingle();

      const curBal = Number(customerProf?.wallet_balance_paise || 0);
      await ctx.supabase
        .from("sb_profiles")
        .update({ wallet_balance_paise: curBal + refundAmount, updated_at: nowIso })
        .eq("id", order.userId);

      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: order.userId,
        type: "refund",
        amount_paise: refundAmount,
        description: `Admin dispute refund for Order #${order.orderNumber}`,
        reference_id: order.id,
      });
    }

    await ctx.supabase.from("sb_order_events").insert({
      id: makeId("ev"),
      order_id: order.id,
      status: "cancelled",
      title: "Admin Dispute Refund Issued",
      description: "Platform Support resolved order and issued an instant refund to SwiftWallet.",
      actor_role: "admin",
    });

    return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("POST /api/admin/orders/[id]/refund error:", err);
    return NextResponse.json({ error: "Refund failed." }, { status: 500 });
  }
}
