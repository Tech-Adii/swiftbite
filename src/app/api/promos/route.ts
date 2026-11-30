import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { validatePromoForQuote } from "@/lib/pricing";
import { mapPromoRow, mapRestaurantRow } from "@/lib/server-helpers";
import { mapSbPromo, mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { data } = await supabase
      .from("sb_promo_codes")
      .select("*")
      .eq("is_active", true)
      .order("min_order_paise", { ascending: true });
    if (data && data.length > 0) {
      return NextResponse.json({ promos: data.map((p) => mapSbPromo(p as Record<string, unknown>)) });
    }
  }

  const db = getDb();
  const rows = db.prepare("SELECT * FROM promo_codes WHERE is_active = 1 ORDER BY min_order_paise ASC").all();
  return NextResponse.json({ promos: rows.map(mapPromoRow) });
}

export async function POST(req: Request) {
  try {
    const db = getDb();
    const supabase = await createSupabaseServerClient();
    const body = (await req.json()) as {
      code?: string;
      subtotalPaise?: number;
      restaurantId?: string;
    };

    const code = (body.code || "").trim().toUpperCase();
    if (!code) {
      return NextResponse.json({ valid: false, reason: "Please enter a promo code." }, { status: 400 });
    }

    let promo = null as ReturnType<typeof mapPromoRow> | null;
    let restaurant: { id: string; isPureVeg: boolean } = { id: body.restaurantId || "", isPureVeg: false };

    if (supabase) {
      const { data: sbPromo } = await supabase
        .from("sb_promo_codes")
        .select("*")
        .ilike("code", code)
        .maybeSingle();
      if (sbPromo) promo = mapSbPromo(sbPromo as Record<string, unknown>);
      if (body.restaurantId) {
        const { data: sbRest } = await supabase
          .from("sb_restaurants")
          .select("*")
          .eq("id", body.restaurantId)
          .maybeSingle();
        if (sbRest) restaurant = mapSbRestaurant(sbRest as Record<string, unknown>);
      }
    }

    if (!promo) {
      const promoRow = db.prepare("SELECT * FROM promo_codes WHERE UPPER(code) = ?").get(code);
      if (promoRow) promo = mapPromoRow(promoRow);
    }
    if (!restaurant.isPureVeg && body.restaurantId) {
      const restRow = db.prepare("SELECT * FROM restaurants WHERE id = ?").get(body.restaurantId);
      if (restRow) restaurant = mapRestaurantRow(restRow);
    }

    if (!promo) {
      return NextResponse.json({ valid: false, reason: `Promo code "${code}" does not exist.` }, { status: 404 });
    }

    const result = validatePromoForQuote(promo, Math.round(body.subtotalPaise || 0), restaurant);
    if (!result.valid) {
      return NextResponse.json({ valid: false, reason: result.reason, promo }, { status: 400 });
    }

    return NextResponse.json({
      valid: true,
      promo,
      discountPaise: result.discountPaise,
      freeDelivery: result.freeDelivery,
    });
  } catch (err) {
    console.error("POST /api/promos error:", err);
    return NextResponse.json({ valid: false, reason: "Failed to validate promo code." }, { status: 500 });
  }
}
