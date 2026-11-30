import { NextResponse } from "next/server";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as { orderId?: string };
    if (!body.orderId) return NextResponse.json({ error: "orderId required." }, { status: 400 });

    const order = await getFullSupabaseOrder(ctx.supabase, body.orderId);
    if (!order || order.userId !== ctx.user.id) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (order.paymentStatus !== "paid") {
      await ctx.supabase
        .from("sb_orders")
        .update({ payment_status: "failed", updated_at: new Date().toISOString() })
        .eq("id", order.id);
    }
    return NextResponse.json({ ok: true, order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("POST /api/payments/razorpay/fail error:", err);
    return NextResponse.json({ error: "Failed to log payment failure." }, { status: 500 });
  }
}
