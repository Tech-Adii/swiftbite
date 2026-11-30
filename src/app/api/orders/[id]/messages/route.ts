import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Sign in to chat." }, { status: 401 });

    const body = (await req.json()) as { message?: string };
    const text = (body.message || "").trim();
    if (!text) return NextResponse.json({ error: "Message cannot be empty." }, { status: 400 });

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    await ctx.supabase.from("sb_order_messages").insert({
      id: makeId("msg"),
      order_id: order.id,
      sender_role: "customer",
      sender_name: ctx.user.name,
      message: text,
    });

    await ctx.supabase
      .from("sb_orders")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", order.id);

    return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("POST /api/orders/[id]/messages error:", err);
    return NextResponse.json({ error: "Failed to send message." }, { status: 500 });
  }
}
