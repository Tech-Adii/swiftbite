import { NextResponse } from "next/server";
import { getActiveSessionContext, mapSbOrder } from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to open the Rider Dashboard." }, { status: 401 });
    }

    const { data: rows, error } = await ctx.supabase
      .from("sb_orders")
      .select(
        "*, sb_restaurants(name, slug, cover_image, area, address, lat, lng, pickup_instructions), sb_order_items(*)"
      )
      .in("status", ["accepted", "preparing", "ready_for_pickup", "out_for_delivery"])
      .order("created_at", { ascending: false })
      .limit(40);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    const orders = (rows || []).map((row) => {
      const ord = mapSbOrder(row as Record<string, unknown>);
      const rawItems = (row as { sb_order_items?: Array<Record<string, unknown>> }).sb_order_items || [];
      ord.items = rawItems.map((ir) => ({
        id: String(ir.id),
        orderId: String(ir.order_id),
        menuItemId: String(ir.menu_item_id),
        itemName: String(ir.item_name),
        dietaryTag: ir.dietary_tag as "veg" | "non_veg" | "vegan" | "egg",
        quantity: Number(ir.quantity),
        unitPricePaise: Number(ir.unit_price_paise),
        selectedModifiers: Array.isArray(ir.selected_modifiers_json) ? ir.selected_modifiers_json : [],
        totalPaise: Number(ir.total_paise),
        notes: String(ir.notes || ""),
      }));
      return ord;
    });

    return NextResponse.json({ orders });
  } catch (err) {
    console.error("GET /api/rider/orders error:", err);
    return NextResponse.json({ error: "Failed to load rider dispatch queue." }, { status: 500 });
  }
}
