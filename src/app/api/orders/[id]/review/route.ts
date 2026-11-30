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
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      foodRating?: number;
      deliveryRating?: number;
      comment?: string;
    };

    const foodRating = Math.max(1, Math.min(5, Math.round(body.foodRating || 5)));
    const deliveryRating = Math.max(1, Math.min(5, Math.round(body.deliveryRating || 5)));
    const comment = (body.comment || "").trim();

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order || order.userId !== ctx.user.id) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.status !== "delivered") {
      return NextResponse.json({ error: "You can review an order once delivered." }, { status: 400 });
    }
    if (order.hasReview) {
      return NextResponse.json({ error: "You have already reviewed this order." }, { status: 409 });
    }

    const { error } = await ctx.supabase.from("sb_reviews").insert({
      id: makeId("rev"),
      order_id: order.id,
      user_id: ctx.user.id,
      user_name: ctx.user.name,
      restaurant_id: order.restaurantId,
      food_rating: foodRating,
      delivery_rating: deliveryRating,
      comment,
    });

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true, order: await getFullSupabaseOrder(ctx.supabase, order.id) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/orders/[id]/review error:", err);
    return NextResponse.json({ error: "Failed to submit review." }, { status: 500 });
  }
}
