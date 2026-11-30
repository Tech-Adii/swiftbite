import { NextResponse } from "next/server";
import { createRazorpayOrder, getRazorpayConfig } from "@/lib/razorpay";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    if (!getRazorpayConfig().isLiveTestMode) {
      return NextResponse.json(
        { error: "Razorpay keys are not configured in razorpay-keys.json yet." },
        { status: 400 }
      );
    }

    const body = (await req.json()) as { orderId?: string };
    if (!body.orderId) return NextResponse.json({ error: "orderId is required." }, { status: 400 });

    const order = await getFullSupabaseOrder(ctx.supabase, body.orderId);
    if (!order || order.userId !== ctx.user.id) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.paymentStatus === "paid") {
      return NextResponse.json({ error: "Order is already paid." }, { status: 400 });
    }

    const rz = await createRazorpayOrder({
      amountPaise: order.totalPaise,
      receipt: `${order.orderNumber}_retry`,
      notes: { orderId: order.id, orderNumber: order.orderNumber },
    });

    await ctx.supabase
      .from("sb_orders")
      .update({
        razorpay_order_id: rz.razorpayOrderId,
        payment_status: "pending",
        updated_at: new Date().toISOString(),
      })
      .eq("id", order.id);

    return NextResponse.json({ razorpayOrder: rz });
  } catch (err) {
    console.error("POST /api/payments/razorpay/create-order error:", err);
    return NextResponse.json({ error: "Failed to initialize Razorpay order." }, { status: 500 });
  }
}
