import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbMenuItem } from "@/lib/supabase/helpers";
import type { DietaryTag, ModifierGroup } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      restaurantId?: string;
      categoryId?: string;
      name?: string;
      description?: string;
      priceRupees?: number;
      dietaryTag?: DietaryTag;
      spiceLevel?: number;
      prepMins?: number;
      calories?: number;
      isBestseller?: boolean;
      portionSize?: string;
      ingredients?: string;
      allergens?: string[];
      modifierGroups?: ModifierGroup[];
    };

    if (!body.restaurantId || !body.name || !body.priceRupees) {
      return NextResponse.json({ error: "Restaurant, dish name, and price are required." }, { status: 400 });
    }

    const { data: rest } = await ctx.supabase
      .from("sb_restaurants")
      .select("id, cover_image")
      .eq("id", body.restaurantId)
      .eq("owner_id", ctx.user.id)
      .maybeSingle();
    if (!rest) return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });

    let categoryId = body.categoryId || "";
    if (!categoryId) {
      const { data: cats } = await ctx.supabase
        .from("sb_menu_categories")
        .select("id")
        .eq("restaurant_id", body.restaurantId)
        .limit(1);
      if (cats && cats.length > 0) {
        categoryId = String(cats[0].id);
      } else {
        categoryId = makeId("cat");
        await ctx.supabase
          .from("sb_menu_categories")
          .insert({ id: categoryId, restaurant_id: body.restaurantId, name: "Chef Specials", sort_order: 1 });
      }
    }

    const itemId = makeId("item");
    const { data: created, error } = await ctx.supabase
      .from("sb_menu_items")
      .insert({
        id: itemId,
        restaurant_id: body.restaurantId,
        category_id: categoryId,
        name: body.name.trim(),
        description: (body.description || "Freshly crafted by our kitchen.").trim(),
        price_paise: Math.max(1000, Math.round(body.priceRupees * 100)),
        image_url: String(rest.cover_image),
        dietary_tag: body.dietaryTag || "veg",
        spice_level: Math.max(0, Math.min(3, Math.round(body.spiceLevel ?? 1))),
        is_bestseller: Boolean(body.isBestseller),
        is_available: true,
        prep_mins: Math.max(5, Math.round(body.prepMins || 15)),
        calories: Math.max(50, Math.round(body.calories || 420)),
        portion_size: (body.portionSize || "").trim(),
        ingredients: (body.ingredients || "").trim(),
        allergens_json: Array.isArray(body.allergens) ? body.allergens : [],
        modifier_groups_json: body.modifierGroups || [],
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: mapSbMenuItem(created as Record<string, unknown>) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/partner/menu error:", err);
    return NextResponse.json({ error: "Failed to create dish." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      itemId?: string;
      name?: string;
      description?: string;
      priceRupees?: number;
      isAvailable?: boolean;
      isBestseller?: boolean;
      dietaryTag?: DietaryTag;
      portionSize?: string;
      ingredients?: string;
      allergens?: string[];
    };

    if (!body.itemId) return NextResponse.json({ error: "itemId is required." }, { status: 400 });

    const { data: updated, error } = await ctx.supabase
      .from("sb_menu_items")
      .update({
        ...(body.name !== undefined ? { name: body.name.trim() } : {}),
        ...(body.description !== undefined ? { description: body.description.trim() } : {}),
        ...(body.priceRupees !== undefined ? { price_paise: Math.max(1000, Math.round(body.priceRupees * 100)) } : {}),
        ...(body.isAvailable !== undefined ? { is_available: body.isAvailable } : {}),
        ...(body.isBestseller !== undefined ? { is_bestseller: body.isBestseller } : {}),
        ...(body.dietaryTag ? { dietary_tag: body.dietaryTag } : {}),
        ...(body.portionSize !== undefined ? { portion_size: body.portionSize.trim() } : {}),
        ...(body.ingredients !== undefined ? { ingredients: body.ingredients.trim() } : {}),
        ...(Array.isArray(body.allergens) ? { allergens_json: body.allergens } : {}),
      })
      .eq("id", body.itemId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ item: mapSbMenuItem(updated as Record<string, unknown>) });
  } catch (err) {
    console.error("PATCH /api/partner/menu error:", err);
    return NextResponse.json({ error: "Failed to update menu item." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get("itemId");
    if (!itemId) return NextResponse.json({ error: "itemId is required." }, { status: 400 });

    await ctx.supabase.from("sb_menu_items").delete().eq("id", itemId);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/partner/menu error:", err);
    return NextResponse.json({ error: "Failed to delete dish." }, { status: 500 });
  }
}
