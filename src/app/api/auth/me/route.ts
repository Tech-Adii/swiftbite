import { NextResponse } from "next/server";
import { getRazorpayConfig } from "@/lib/razorpay";
import { getActiveSessionContext, mapSbAddress } from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const ctx = await getActiveSessionContext();
    const rzCfg = getRazorpayConfig();

    const razorpayMeta = {
      configured: rzCfg.isLiveTestMode,
      keyId: rzCfg.isLiveTestMode ? rzCfg.keyId : "",
      source: rzCfg.source,
    };

    if (ctx.mode === "guest") {
      return NextResponse.json({
        user: null,
        addresses: [],
        favoriteIds: [],
        razorpay: razorpayMeta,
      });
    }

    const [{ data: addrRows }, { data: favRows }] = await Promise.all([
      ctx.supabase
        .from("sb_addresses")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("is_default", { ascending: false }),
      ctx.supabase.from("sb_favorites").select("restaurant_id").eq("user_id", ctx.user.id),
    ]);

    return NextResponse.json({
      user: ctx.user,
      addresses: (addrRows || []).map((r) => mapSbAddress(r as Record<string, unknown>)),
      favoriteIds: (favRows || []).map((r) => String(r.restaurant_id)),
      razorpay: razorpayMeta,
    });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json({ error: "Failed to load session." }, { status: 500 });
  }
}
