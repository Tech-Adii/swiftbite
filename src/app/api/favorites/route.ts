import { NextResponse } from "next/server";
import { getActiveSessionContext, mapSbRestaurant } from "@/lib/supabase/helpers";

export async function GET() {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") return NextResponse.json({ favorites: [] });

  const { data } = await ctx.supabase
    .from("sb_favorites")
    .select("restaurant_id, sb_restaurants(*)")
    .eq("user_id", ctx.user.id);

  const favorites = (data || [])
    .map((row) => {
      const joined = (row as { sb_restaurants?: unknown }).sb_restaurants;
      return (Array.isArray(joined) ? joined[0] : joined) as Record<string, unknown> | null;
    })
    .filter((r): r is Record<string, unknown> => Boolean(r))
    .map((r) => mapSbRestaurant(r));

  return NextResponse.json({ favorites });
}

export async function POST(req: Request) {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") {
    return NextResponse.json({ error: "Sign in to favorite restaurants." }, { status: 401 });
  }

  const body = (await req.json()) as { restaurantId?: string };
  if (!body.restaurantId) {
    return NextResponse.json({ error: "restaurantId is required." }, { status: 400 });
  }

  const { data: exists } = await ctx.supabase
    .from("sb_favorites")
    .select("restaurant_id")
    .eq("user_id", ctx.user.id)
    .eq("restaurant_id", body.restaurantId)
    .maybeSingle();

  if (exists) {
    await ctx.supabase
      .from("sb_favorites")
      .delete()
      .eq("user_id", ctx.user.id)
      .eq("restaurant_id", body.restaurantId);
  } else {
    await ctx.supabase
      .from("sb_favorites")
      .insert({ user_id: ctx.user.id, restaurant_id: body.restaurantId });
  }

  const { data: favs } = await ctx.supabase
    .from("sb_favorites")
    .select("restaurant_id")
    .eq("user_id", ctx.user.id);

  return NextResponse.json({
    favorited: !exists,
    favoriteIds: (favs || []).map((r) => String(r.restaurant_id)),
  });
}
