import { NextResponse } from "next/server";
import {
  getActiveSessionContext,
  mapSbMenuCategory,
  mapSbMenuItem,
  mapSbOrder,
  mapSbRestaurant,
} from "@/lib/supabase/helpers";
import type { SelectedModifier } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to access Partner Portal." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const requestedRestId = searchParams.get("restaurantId");

    const { data: restRows } = await ctx.supabase
      .from("sb_restaurants")
      .select("*")
      .eq("owner_id", ctx.user.id)
      .order("name", { ascending: true });

    const restaurants = (restRows || []).map((r) => mapSbRestaurant(r as Record<string, unknown>));
    if (restaurants.length === 0) {
      return NextResponse.json({
        restaurants: [],
        activeRestaurant: null,
        orders: [],
        categories: [],
        menuItems: [],
        analytics: null,
      });
    }

    const activeRestaurant = restaurants.find((r) => r.id === requestedRestId) || restaurants[0];
    const [{ data: ordRows }, { data: catRows }, { data: itemRows }] = await Promise.all([
      ctx.supabase
        .from("sb_orders")
        .select("*, sb_restaurants(name, slug, cover_image, area), sb_order_items(*)")
        .eq("restaurant_id", activeRestaurant.id)
        .neq("status", "pending_payment")
        .order("created_at", { ascending: false })
        .limit(60),
      ctx.supabase
        .from("sb_menu_categories")
        .select("*")
        .eq("restaurant_id", activeRestaurant.id)
        .order("sort_order", { ascending: true }),
      ctx.supabase
        .from("sb_menu_items")
        .select("*")
        .eq("restaurant_id", activeRestaurant.id)
        .order("is_bestseller", { ascending: false }),
    ]);

    const orders = (ordRows || []).map((row) => {
      const o = mapSbOrder(row as Record<string, unknown>);
      const rawItems = (row as { sb_order_items?: Array<Record<string, unknown>> }).sb_order_items || [];
      o.items = rawItems.map((ir) => ({
        id: String(ir.id),
        orderId: String(ir.order_id),
        menuItemId: String(ir.menu_item_id),
        itemName: String(ir.item_name),
        dietaryTag: ir.dietary_tag as "veg" | "non_veg" | "vegan" | "egg",
        quantity: Number(ir.quantity),
        unitPricePaise: Number(ir.unit_price_paise),
        selectedModifiers: Array.isArray(ir.selected_modifiers_json)
          ? (ir.selected_modifiers_json as SelectedModifier[])
          : [],
        totalPaise: Number(ir.total_paise),
        notes: String(ir.notes || ""),
      }));
      return o;
    });

    const validOrders = orders.filter((o) => !["cancelled", "rejected"].includes(o.status));
    const grossRevenuePaise = validOrders.reduce((s, o) => s + o.subtotalPaise, 0);
    const commissionPaise = Math.round((grossRevenuePaise * activeRestaurant.commissionBps) / 10000);
    const netPayoutPaise = grossRevenuePaise - commissionPaise;

    const dishCounts = new Map<string, { name: string; count: number; revenuePaise: number }>();
    for (const o of validOrders) {
      for (const it of o.items || []) {
        const cur = dishCounts.get(it.itemName) || { name: it.itemName, count: 0, revenuePaise: 0 };
        cur.count += it.quantity;
        cur.revenuePaise += it.totalPaise;
        dishCounts.set(it.itemName, cur);
      }
    }

    return NextResponse.json({
      restaurants,
      activeRestaurant,
      orders,
      categories: (catRows || []).map((c) => mapSbMenuCategory(c as Record<string, unknown>)),
      menuItems: (itemRows || []).map((m) => mapSbMenuItem(m as Record<string, unknown>)),
      analytics: {
        totalOrders: validOrders.length,
        activeQueueCount: orders.filter((o) =>
          ["placed", "accepted", "preparing", "ready_for_pickup", "out_for_delivery"].includes(o.status)
        ).length,
        grossRevenuePaise,
        commissionPaise,
        netPayoutPaise,
        topDishes: Array.from(dishCounts.values()).sort((a, b) => b.count - a.count).slice(0, 5),
      },
    });
  } catch (err) {
    console.error("GET /api/partner/dashboard error:", err);
    return NextResponse.json({ error: "Failed to load partner dashboard." }, { status: 500 });
  }
}
