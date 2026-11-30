import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { calculateUnitPricePaise } from "@/lib/pricing";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbGroupCart } from "@/lib/supabase/helpers";
import type { SelectedModifier } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ groupCarts: [] });

    const { data: rows } = await ctx.supabase
      .from("sb_group_carts")
      .select("*, sb_restaurants(name, slug)")
      .eq("host_user_id", ctx.user.id)
      .order("created_at", { ascending: false })
      .limit(12);

    const groupCarts = (rows || []).map((gc) => {
      const restRaw = (gc as { sb_restaurants?: Record<string, unknown> }).sb_restaurants || null;
      return mapSbGroupCart(gc as Record<string, unknown>, [], restRaw);
    });

    return NextResponse.json({ groupCarts });
  } catch (err) {
    console.error("GET /api/group-carts error:", err);
    return NextResponse.json({ groupCarts: [] });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to start a group order." }, { status: 401 });
    }

    const body = (await req.json()) as {
      restaurantId?: string;
      title?: string;
      splitMode?: "host_pays" | "equal_split" | "itemized";
      isOfficeLunch?: boolean;
      perPersonBudgetRupees?: number;
      deadlineMins?: number;
      invitedMembers?: string[];
      isReusableTemplate?: boolean;
      targetHeadcount?: number;
      cloneFromGroupId?: string;
      newHeadcount?: number;
      initialItems?: Array<{
        menuItemId: string;
        quantity: number;
        selectedModifiers?: SelectedModifier[];
        notes?: string;
      }>;
    };

    let restaurantId = body.restaurantId || "";
    let title = (body.title || (body.isOfficeLunch ? "Team Office Lunch" : "Group Order")).trim();
    let splitMode = body.splitMode || "itemized";
    let isOfficeLunch = Boolean(body.isOfficeLunch);
    let perPersonBudgetPaise = Math.max(0, Math.round((body.perPersonBudgetRupees || 0) * 100));
    let invitedMembers = Array.isArray(body.invitedMembers)
      ? body.invitedMembers.map((m) => m.trim()).filter(Boolean)
      : [ctx.user.name];
    let targetHeadcount = Math.max(1, Math.round(body.targetHeadcount || invitedMembers.length || 4));
    let parentGroupId: string | null = null;

    if (body.cloneFromGroupId) {
      const { data: src } = await ctx.supabase
        .from("sb_group_carts")
        .select("*")
        .eq("id", body.cloneFromGroupId)
        .maybeSingle();

      if (!src) return NextResponse.json({ error: "Saved group order not found." }, { status: 404 });
      restaurantId = String(src.restaurant_id);
      title = `${String(src.title || "Team Order")} (Repeat)`;
      splitMode = src.split_mode as typeof splitMode;
      isOfficeLunch = Boolean(src.is_office_lunch);
      perPersonBudgetPaise = Number(src.per_person_budget_paise || 0);
      invitedMembers = Array.isArray(src.invited_members_json)
        ? (src.invited_members_json as string[])
        : [ctx.user.name];
      targetHeadcount = Math.max(
        1,
        Math.round(body.newHeadcount || Number(src.target_headcount || invitedMembers.length || 4))
      );
      parentGroupId = String(src.id);
    }

    if (!restaurantId) {
      return NextResponse.json({ error: "restaurantId is required." }, { status: 400 });
    }

    const { data: rest } = await ctx.supabase
      .from("sb_restaurants")
      .select("id")
      .eq("id", restaurantId)
      .eq("status", "approved")
      .maybeSingle();
    if (!rest) return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });

    const id = makeId("grp");
    const code = `SB${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const orderDeadlineAt =
      isOfficeLunch && (body.deadlineMins || body.cloneFromGroupId)
        ? new Date(Date.now() + Math.max(10, Math.min(240, body.deadlineMins || 45)) * 60_000).toISOString()
        : null;

    await ctx.supabase.from("sb_group_carts").insert({
      id,
      code,
      title,
      host_user_id: ctx.user.id,
      host_name: ctx.user.name,
      restaurant_id: restaurantId,
      status: "open",
      split_mode: splitMode,
      is_office_lunch: isOfficeLunch,
      per_person_budget_paise: perPersonBudgetPaise,
      order_deadline_at: orderDeadlineAt,
      invited_members_json: invitedMembers,
      is_reusable_template: Boolean(body.isReusableTemplate || body.cloneFromGroupId),
      target_headcount: targetHeadcount,
      parent_group_id: parentGroupId,
    });

    if (Array.isArray(body.initialItems) && body.initialItems.length > 0 && !body.cloneFromGroupId) {
      const { data: menuRows } = await ctx.supabase
        .from("sb_menu_items")
        .select("id, price_paise")
        .eq("restaurant_id", restaurantId);
      const priceMap = new Map((menuRows || []).map((m) => [String(m.id), Number(m.price_paise)]));

      const toInsert = body.initialItems
        .filter((it) => priceMap.has(it.menuItemId))
        .map((it) => {
          const mods = Array.isArray(it.selectedModifiers) ? it.selectedModifiers : [];
          return {
            id: makeId("gci"),
            group_cart_id: id,
            participant_name: ctx.user.name,
            participant_id: ctx.user.id,
            menu_item_id: it.menuItemId,
            quantity: Math.max(1, Math.round(it.quantity || 1)),
            selected_modifiers_json: mods,
            unit_price_paise: calculateUnitPricePaise(priceMap.get(it.menuItemId)!, mods),
            notes: (it.notes || "").trim(),
          };
        });
      if (toInsert.length > 0) {
        await ctx.supabase.from("sb_group_cart_items").insert(toInsert);
      }
    }

    return NextResponse.json(
      { groupCart: { id, code, restaurantId, splitMode, status: "open", isOfficeLunch } },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/group-carts error:", err);
    return NextResponse.json({ error: "Failed to create group order." }, { status: 500 });
  }
}
