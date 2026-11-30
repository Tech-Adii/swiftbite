import { NextResponse } from "next/server";
import { calculateUnitPricePaise } from "@/lib/pricing";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext } from "@/lib/supabase/helpers";
import type { ModifierGroup, SelectedModifier } from "@/lib/types";

export async function POST(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to add dishes to a group cart." }, { status: 401 });
    }

    const body = (await req.json()) as {
      participantName?: string;
      menuItemId?: string;
      quantity?: number;
      selectedModifiers?: SelectedModifier[];
      notes?: string;
    };

    const participantName = (body.participantName || ctx.user.name).trim().slice(0, 40);
    if (!body.menuItemId) return NextResponse.json({ error: "menuItemId is required." }, { status: 400 });

    const { data: gc } = await ctx.supabase
      .from("sb_group_carts")
      .select("*")
      .ilike("code", code)
      .maybeSingle();

    if (!gc) return NextResponse.json({ error: "Group order room not found." }, { status: 404 });
    if (gc.status !== "open") {
      return NextResponse.json({ error: "This group order is locked or checked out." }, { status: 400 });
    }
    if (gc.order_deadline_at && new Date(String(gc.order_deadline_at)).getTime() < Date.now()) {
      return NextResponse.json(
        { error: "The ordering deadline for this Office Lunch room has passed." },
        { status: 400 }
      );
    }

    const { data: mi } = await ctx.supabase
      .from("sb_menu_items")
      .select("*")
      .eq("id", body.menuItemId)
      .eq("restaurant_id", gc.restaurant_id)
      .eq("is_available", true)
      .maybeSingle();
    if (!mi) return NextResponse.json({ error: "Dish is unavailable." }, { status: 404 });

    const groups = Array.isArray(mi.modifier_groups_json)
      ? (mi.modifier_groups_json as ModifierGroup[])
      : [];
    const validatedMods: SelectedModifier[] = [];
    for (const sel of body.selectedModifiers || []) {
      const grp = groups.find((g) => g.id === sel.groupId);
      const opt = grp?.options.find((o) => o.id === sel.optionId);
      if (grp && opt) {
        validatedMods.push({
          groupId: grp.id,
          groupTitle: grp.title,
          optionId: opt.id,
          optionName: opt.name,
          pricePaise: opt.pricePaise,
        });
      }
    }

    const unitPricePaise = calculateUnitPricePaise(Number(mi.price_paise), validatedMods);
    await ctx.supabase.from("sb_group_cart_items").insert({
      id: makeId("gci"),
      group_cart_id: String(gc.id),
      participant_name: participantName,
      participant_id: ctx.user.id,
      menu_item_id: String(mi.id),
      quantity: Math.max(1, Math.min(20, Math.round(body.quantity || 1))),
      selected_modifiers_json: validatedMods,
      unit_price_paise: unitPricePaise,
      notes: (body.notes || "").trim(),
    });

    const { GET: getRoom } = await import("../route");
    return getRoom(req, context);
  } catch (err) {
    console.error("POST /api/group-carts/[code]/items error:", err);
    return NextResponse.json({ error: "Failed to add item to group cart." }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const itemId = searchParams.get("itemId");
    if (!itemId) return NextResponse.json({ error: "itemId query param required." }, { status: 400 });

    const { data: gc } = await ctx.supabase
      .from("sb_group_carts")
      .select("id, status")
      .ilike("code", code)
      .maybeSingle();

    if (!gc) return NextResponse.json({ error: "Group order room not found." }, { status: 404 });
    if (gc.status !== "open") return NextResponse.json({ error: "Cannot edit locked room." }, { status: 400 });

    await ctx.supabase.from("sb_group_cart_items").delete().eq("id", itemId).eq("group_cart_id", String(gc.id));
    const { GET: getRoom } = await import("../route");
    return getRoom(req, context);
  } catch (err) {
    console.error("DELETE /api/group-carts/[code]/items error:", err);
    return NextResponse.json({ error: "Failed to remove item." }, { status: 500 });
  }
}
