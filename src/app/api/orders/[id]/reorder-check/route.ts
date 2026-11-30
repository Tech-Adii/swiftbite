import { NextResponse } from "next/server";
import { calculateUnitPricePaise } from "@/lib/pricing";
import {
  getActiveSessionContext,
  getFullSupabaseOrder,
  mapSbMenuItem,
  mapSbRestaurant,
} from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to check reorder availability." }, { status: 401 });
    }

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const [{ data: restRow }, { data: menuRows }, { data: openRestRows }] = await Promise.all([
      ctx.supabase.from("sb_restaurants").select("*").eq("id", order.restaurantId).maybeSingle(),
      ctx.supabase
        .from("sb_menu_items")
        .select("*")
        .eq("restaurant_id", order.restaurantId)
        .order("is_bestseller", { ascending: false }),
      ctx.supabase.from("sb_restaurants").select("*").eq("status", "approved").eq("is_open", true),
    ]);

    const restaurant = restRow ? mapSbRestaurant(restRow as Record<string, unknown>) : null;
    const menuItems = (menuRows || []).map((r) => mapSbMenuItem(r as Record<string, unknown>));
    const menuMap = new Map(menuItems.map((m) => [m.id, m]));
    const availableAlternatives = menuItems.filter((m) => m.isAvailable);

    const itemChecks = (order.items || []).map((it) => {
      const liveItem = menuMap.get(it.menuItemId);
      const isAvailable = Boolean(liveItem && liveItem.isAvailable);
      const liveUnitPricePaise = liveItem
        ? calculateUnitPricePaise(liveItem.pricePaise, it.selectedModifiers)
        : it.unitPricePaise;
      const priceDiffPaise = liveItem ? liveUnitPricePaise - it.unitPricePaise : 0;

      return {
        orderItemId: it.id,
        menuItemId: it.menuItemId,
        itemName: it.itemName,
        dietaryTag: liveItem?.dietaryTag || it.dietaryTag,
        imageUrl: liveItem?.imageUrl || order.restaurantImage || "/images/rest-spice-route.jpg",
        quantity: it.quantity,
        selectedModifiers: it.selectedModifiers,
        notes: it.notes,
        oldUnitPricePaise: it.unitPricePaise,
        liveUnitPricePaise,
        priceDiffPaise,
        isAvailable,
        issue: !liveItem
          ? ("removed" as const)
          : !liveItem.isAvailable
          ? ("sold_out" as const)
          : priceDiffPaise !== 0
          ? ("price_changed" as const)
          : ("ok" as const),
        liveItem: liveItem || null,
      };
    });

    const comparableOpenKitchens =
      restaurant && !restaurant.isOpen
        ? (openRestRows || [])
            .map((r) => mapSbRestaurant(r as Record<string, unknown>))
            .filter(
              (r) =>
                r.id !== restaurant.id &&
                r.cuisines.some((c) => restaurant.cuisines.includes(c))
            )
            .slice(0, 3)
        : [];

    return NextResponse.json({
      orderNumber: order.orderNumber,
      restaurant,
      kitchenOpen: Boolean(restaurant?.isOpen),
      hasIssues:
        !restaurant?.isOpen || itemChecks.some((ic) => ic.issue !== "ok"),
      itemChecks,
      availableAlternatives,
      comparableOpenKitchens,
    });
  } catch (err) {
    console.error("POST /api/orders/[id]/reorder-check error:", err);
    return NextResponse.json({ error: "Failed to check reorder items." }, { status: 500 });
  }
}
