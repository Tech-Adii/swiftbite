import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbPromo } from "@/lib/supabase/helpers";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const body = (await req.json()) as {
      code?: string;
      title?: string;
      description?: string;
      discountType?: "percent" | "flat";
      discountValue?: number;
      maxDiscountRupees?: number;
      minOrderRupees?: number;
      pureVegOnly?: boolean;
      usageLimit?: number;
    };

    const code = (body.code || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!code || !body.title) {
      return NextResponse.json({ error: "Promo code and title are required." }, { status: 400 });
    }

    const discountType = body.discountType === "flat" ? "flat" : "percent";
    const discountValue =
      discountType === "percent"
        ? Math.max(5, Math.min(80, Math.round(body.discountValue || 20)))
        : Math.max(1000, Math.round((body.discountValue || 50) * 100));

    const maxDiscountPaise = Math.max(0, Math.round((body.maxDiscountRupees || 150) * 100));
    const minOrderPaise = Math.max(0, Math.round((body.minOrderRupees || 199) * 100));
    const expiresAt = new Date(Date.now() + 90 * 86_400_000).toISOString();

    const id = makeId("prm");
    const { data: created, error } = await ctx.supabase
      .from("sb_promo_codes")
      .insert({
        id,
        code,
        title: body.title.trim(),
        description: (body.description || "Platform promotional offer").trim(),
        discount_type: discountType,
        discount_value: discountValue,
        max_discount_paise: maxDiscountPaise,
        min_order_paise: minOrderPaise,
        restaurant_id: null,
        pure_veg_only: Boolean(body.pureVegOnly),
        usage_limit: Math.max(1, Math.round(body.usageLimit || 1000)),
        used_count: 0,
        is_active: true,
        expires_at: expiresAt,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ promo: mapSbPromo(created as Record<string, unknown>) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/admin/promos error:", err);
    return NextResponse.json({ error: "Failed to create promo." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const body = (await req.json()) as { id?: string; isActive?: boolean };
    if (!body.id) return NextResponse.json({ error: "Promo ID required." }, { status: 400 });

    const { data: updated, error } = await ctx.supabase
      .from("sb_promo_codes")
      .update({ is_active: Boolean(body.isActive) })
      .eq("id", body.id)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ promo: mapSbPromo(updated as Record<string, unknown>) });
  } catch (err) {
    console.error("PATCH /api/admin/promos error:", err);
    return NextResponse.json({ error: "Failed to update promo." }, { status: 500 });
  }
}
