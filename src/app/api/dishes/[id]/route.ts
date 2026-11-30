import { NextResponse } from "next/server";
import { mapSbMenuItem, mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supabase = await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ error: "Database unavailable." }, { status: 500 });

    const { data: itemRow } = await supabase
      .from("sb_menu_items")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!itemRow) {
      return NextResponse.json({ error: "Dish not found." }, { status: 404 });
    }

    const dish = mapSbMenuItem(itemRow as Record<string, unknown>);
    const [{ data: restRow }, { data: allRestRows }] = await Promise.all([
      supabase.from("sb_restaurants").select("*").eq("id", dish.restaurantId).maybeSingle(),
      supabase.from("sb_restaurants").select("*").eq("status", "approved").eq("is_open", true),
    ]);

    if (!restRow) {
      return NextResponse.json({ error: "Kitchen not found." }, { status: 404 });
    }

    const restaurant = mapSbRestaurant(restRow as Record<string, unknown>);
    const comparableKitchens = !restaurant.isOpen
      ? (allRestRows || [])
          .map((r) => mapSbRestaurant(r as Record<string, unknown>))
          .filter(
            (r) =>
              r.id !== restaurant.id &&
              r.cuisines.some((c) => restaurant.cuisines.includes(c))
          )
          .slice(0, 3)
      : [];

    return NextResponse.json({ dish, restaurant, comparableKitchens });
  } catch (err) {
    console.error("GET /api/dishes/[id] error:", err);
    return NextResponse.json({ error: "Failed to load dish." }, { status: 500 });
  }
}
