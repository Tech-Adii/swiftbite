import { NextResponse } from "next/server";
import { getActiveSessionContext, mapSbRestaurant } from "@/lib/supabase/helpers";
import type { RestaurantStatus } from "@/lib/types";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const { data: row } = await ctx.supabase
      .from("sb_restaurants")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (!row) return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });

    const body = (await req.json()) as {
      status?: RestaurantStatus;
      commissionBps?: number;
    };

    const nextStatus =
      body.status && ["pending", "approved", "suspended"].includes(body.status)
        ? body.status
        : (row.status as RestaurantStatus);
    const nextCommission =
      body.commissionBps !== undefined
        ? Math.max(500, Math.min(3500, Math.round(body.commissionBps)))
        : Number(row.commission_bps);

    const { data: updated, error } = await ctx.supabase
      .from("sb_restaurants")
      .update({ status: nextStatus, commission_bps: nextCommission })
      .eq("id", id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ restaurant: mapSbRestaurant(updated as Record<string, unknown>) });
  } catch (err) {
    console.error("PATCH /api/admin/restaurants/[id] error:", err);
    return NextResponse.json({ error: "Failed to update restaurant status." }, { status: 500 });
  }
}
