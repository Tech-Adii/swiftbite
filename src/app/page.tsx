import { HomeDiscovery } from "@/components/customer/HomeDiscovery";
import { getDb } from "@/lib/db";
import { mapPromoRow, mapRestaurantRow } from "@/lib/server-helpers";
import { mapSbPromo, mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  let restaurants = [] as ReturnType<typeof mapRestaurantRow>[];
  let promos = [] as ReturnType<typeof mapPromoRow>[];

  if (supabase) {
    const [{ data: sbRests }, { data: sbPromos }] = await Promise.all([
      supabase
        .from("sb_restaurants")
        .select("*")
        .eq("status", "approved")
        .order("is_open", { ascending: false })
      .order("rating", { ascending: false }),
      supabase
        .from("sb_promo_codes")
        .select("*")
        .eq("is_active", true)
        .order("min_order_paise", { ascending: true }),
    ]);
    if (sbRests && sbRests.length > 0) {
      restaurants = sbRests.map((r) => mapSbRestaurant(r as Record<string, unknown>));
    }
    if (sbPromos && sbPromos.length > 0) {
      promos = sbPromos.map((p) => mapSbPromo(p as Record<string, unknown>));
    }
  }

  if (restaurants.length === 0 || promos.length === 0) {
    const db = getDb();
    if (restaurants.length === 0) {
      restaurants = db
        .prepare("SELECT * FROM restaurants WHERE status = 'approved' ORDER BY rating DESC, review_count DESC")
        .all()
        .map(mapRestaurantRow);
    }
    if (promos.length === 0) {
      promos = db
        .prepare("SELECT * FROM promo_codes WHERE is_active = 1 ORDER BY min_order_paise ASC")
        .all()
        .map(mapPromoRow);
    }
  }

  return <HomeDiscovery initialRestaurants={restaurants} initialPromos={promos} />;
}
