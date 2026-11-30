import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import {
  getActiveSessionContext,
  mapSbGroupCart,
  mapSbMenuItem,
  mapSbRestaurant,
} from "@/lib/supabase/helpers";
import type { DietaryTag, ReadyParticipantState, SelectedModifier, SplitMode } from "@/lib/types";

export const dynamic = "force-dynamic";

async function loadSupabaseGroupCart(code: string) {
  const ctx = await getActiveSessionContext();
  if (ctx.mode === "guest") {
    const { createSupabaseServerClient } = await import("@/lib/supabase/server");
    const supabase = await createSupabaseServerClient();
    if (!supabase) return null;
    return queryRoom(supabase, code);
  }
  return queryRoom(ctx.supabase, code);
}

async function queryRoom(supabase: NonNullable<Awaited<ReturnType<typeof import("@/lib/supabase/server").createSupabaseServerClient>>>, code: string) {
  const { data: gc } = await supabase
    .from("sb_group_carts")
    .select("*, sb_restaurants(*)")
    .ilike("code", code)
    .maybeSingle();

  if (!gc) return null;

  const restRaw = gc.sb_restaurants;
  const rest = (Array.isArray(restRaw) ? restRaw[0] : restRaw) as Record<string, unknown>;
  const [{ data: items }, { data: menuRows }, { data: memberRows }] = await Promise.all([
    supabase
      .from("sb_group_cart_items")
      .select("*, sb_menu_items(name, dietary_tag, image_url)")
      .eq("group_cart_id", String(gc.id))
      .order("created_at", { ascending: true }),
    supabase
      .from("sb_menu_items")
      .select("*")
      .eq("restaurant_id", String(gc.restaurant_id))
      .eq("is_available", true)
      .order("is_bestseller", { ascending: false }),
    supabase
      .from("sb_group_cart_members")
      .select("*")
      .eq("group_cart_id", String(gc.id)),
  ]);

  const mappedItems = (items || []).map((ir) => {
    const miRaw = ir.sb_menu_items;
    const mi = (Array.isArray(miRaw) ? miRaw[0] : miRaw) as {
      name?: string;
      dietary_tag?: DietaryTag;
      image_url?: string;
    } | null;
    return {
      id: String(ir.id),
      groupCartId: String(ir.group_cart_id),
      participantName: String(ir.participant_name),
      participantId: String(ir.participant_id),
      menuItemId: String(ir.menu_item_id),
      itemName: mi?.name || "Dish",
      dietaryTag: mi?.dietary_tag || "veg",
      imageUrl: mi?.image_url || "/images/rest-spice-route.jpg",
      quantity: Number(ir.quantity),
      selectedModifiers: Array.isArray(ir.selected_modifiers_json)
        ? (ir.selected_modifiers_json as SelectedModifier[])
        : [],
      unitPricePaise: Number(ir.unit_price_paise),
      notes: String(ir.notes || ""),
      createdAt: String(ir.created_at),
    };
  });

  const memberStates: ReadyParticipantState[] = (memberRows || []).map((m) => ({
    participantName: String(m.participant_name),
    participantId: String(m.user_id),
    ready: Boolean(m.is_ready),
    updatedAt: String(m.updated_at),
  }));

  const groupCart = mapSbGroupCart(gc as Record<string, unknown>, mappedItems, rest);
  if (memberStates.length > 0) {
    groupCart.readyParticipants = memberStates;
  }

  return {
    groupCart,
    restaurant: rest ? mapSbRestaurant(rest) : null,
    menuItems: (menuRows || []).map((m) => mapSbMenuItem(m as Record<string, unknown>)),
  };
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sbData = await loadSupabaseGroupCart(code);
    if (!sbData) return NextResponse.json({ error: "Group order room not found." }, { status: 404 });
    return NextResponse.json(sbData);
  } catch (err) {
    console.error("GET /api/group-carts/[code] error:", err);
    return NextResponse.json({ error: "Failed to load group cart." }, { status: 500 });
  }
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const sbData = await loadSupabaseGroupCart(code);
    if (!sbData?.groupCart) return NextResponse.json({ error: "Group order not found." }, { status: 404 });

    const body = (await req.json()) as {
      action?: "toggle_ready" | "update_settings";
      participantName?: string;
      ready?: boolean;
      title?: string;
      splitMode?: SplitMode;
      status?: "open" | "locked";
      isOfficeLunch?: boolean;
      perPersonBudgetRupees?: number;
      deadlineMins?: number;
      invitedMembers?: string[];
      isReusableTemplate?: boolean;
      targetHeadcount?: number;
    };

    if (body.action === "toggle_ready") {
      const pName = (body.participantName || ctx.user.name).trim().slice(0, 40);
      const { data: existingMember } = await ctx.supabase
        .from("sb_group_cart_members")
        .select("*")
        .eq("group_cart_id", sbData.groupCart.id)
        .eq("user_id", ctx.user.id)
        .eq("participant_name", pName)
        .maybeSingle();

      const nextReady = body.ready !== undefined ? body.ready : !Boolean(existingMember?.is_ready);
      const nowIso = new Date().toISOString();

      if (existingMember) {
        await ctx.supabase
          .from("sb_group_cart_members")
          .update({ is_ready: nextReady, updated_at: nowIso })
          .eq("id", existingMember.id);
      } else {
        await ctx.supabase.from("sb_group_cart_members").insert({
          id: makeId("gcm"),
          group_cart_id: sbData.groupCart.id,
          user_id: ctx.user.id,
          participant_name: pName,
          is_ready: nextReady,
          updated_at: nowIso,
        });
      }

      return NextResponse.json({ groupCart: (await loadSupabaseGroupCart(code))?.groupCart });
    }

    if (ctx.user.id !== sbData.groupCart.hostUserId) {
      return NextResponse.json({ error: "Only the group host can update room settings." }, { status: 403 });
    }

    const updatePayload: Record<string, unknown> = {};
    if (body.title !== undefined) updatePayload.title = body.title.trim() || sbData.groupCart.title;
    if (body.splitMode && ["host_pays", "equal_split", "itemized"].includes(body.splitMode)) {
      updatePayload.split_mode = body.splitMode;
    }
    if (body.status && ["open", "locked"].includes(body.status) && sbData.groupCart.status !== "checked_out") {
      updatePayload.status = body.status;
    }
    if (body.isOfficeLunch !== undefined) updatePayload.is_office_lunch = body.isOfficeLunch;
    if (body.perPersonBudgetRupees !== undefined) {
      updatePayload.per_person_budget_paise = Math.max(0, Math.round(body.perPersonBudgetRupees * 100));
    }
    if (body.deadlineMins !== undefined) {
      updatePayload.order_deadline_at =
        body.deadlineMins > 0 ? new Date(Date.now() + body.deadlineMins * 60_000).toISOString() : null;
    }
    if (Array.isArray(body.invitedMembers)) {
      updatePayload.invited_members_json = body.invitedMembers.map((m) => m.trim()).filter(Boolean);
    }
    if (body.isReusableTemplate !== undefined) updatePayload.is_reusable_template = body.isReusableTemplate;
    if (body.targetHeadcount !== undefined) {
      updatePayload.target_headcount = Math.max(1, Math.round(body.targetHeadcount));
    }

    if (Object.keys(updatePayload).length > 0) {
      await ctx.supabase.from("sb_group_carts").update(updatePayload).eq("id", sbData.groupCart.id);
    }
    return NextResponse.json({ groupCart: (await loadSupabaseGroupCart(code))?.groupCart });
  } catch (err) {
    console.error("PATCH /api/group-carts/[code] error:", err);
    return NextResponse.json({ error: "Failed to update group cart." }, { status: 500 });
  }
}
