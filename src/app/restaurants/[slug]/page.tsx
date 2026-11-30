import { notFound } from "next/navigation";
import { RestaurantDetailView } from "@/components/customer/RestaurantDetailView";
import { getDb } from "@/lib/db";
import {
  mapMenuCategoryRow,
  mapMenuItemRow,
  mapPromoRow,
  mapRestaurantRow,
  mapReviewRow,
} from "@/lib/server-helpers";
import {
  mapSbMenuCategory,
  mapSbMenuItem,
  mapSbPromo,
  mapSbRestaurant,
  mapSbReview,
} from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function RestaurantPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const supabase = await createSupabaseServerClient();

  if (supabase) {
    const { data: sbRest } = await supabase
      .from("sb_restaurants")
      .select("*")
      .or(`slug.eq.${slug},id.eq.${slug}`)
      .maybeSingle();

    if (sbRest) {
      const restaurant = mapSbRestaurant(sbRest as Record<string, unknown>);
      const [{ data: cats }, { data: items }, { data: revs }, { data: promos }, { data: openRows }] =
        await Promise.all([
          supabase
            .from("sb_menu_categories")
            .select("*")
            .eq("restaurant_id", restaurant.id)
            .order("sort_order", { ascending: true }),
          supabase
            .from("sb_menu_items")
            .select("*")
            .eq("restaurant_id", restaurant.id)
            .order("is_bestseller", { ascending: false }),
          supabase
            .from("sb_reviews")
            .select("*")
            .eq("restaurant_id", restaurant.id)
            .order("created_at", { ascending: false })
            .limit(20),
          supabase
            .from("sb_promo_codes")
            .select("*")
            .eq("is_active", true)
            .order("min_order_paise", { ascending: true }),
          !restaurant.isOpen
            ? supabase.from("sb_restaurants").select("*").eq("status", "approved").eq("is_open", true)
            : Promise.resolve({ data: [] }),
        ]);

      const comparableKitchens = !restaurant.isOpen
        ? (openRows || [])
            .map((r) => mapSbRestaurant(r as Record<string, unknown>))
            .filter(
              (r) =>
                r.id !== restaurant.id &&
                r.cuisines.some((c) => restaurant.cuisines.includes(c))
            )
            .slice(0, 3)
        : [];

      return (
        <RestaurantDetailView
          restaurant={restaurant}
          categories={(cats || []).map((c) => mapSbMenuCategory(c as Record<string, unknown>))}
          items={(items || []).map((i) => mapSbMenuItem(i as Record<string, unknown>))}
          reviews={(revs || []).map((r) => mapSbReview(r as Record<string, unknown>))}
          promos={(promos || [])
            .map((p) => mapSbPromo(p as Record<string, unknown>))
            .filter((p) => !p.restaurantId || p.restaurantId === restaurant.id)}
          comparableKitchens={comparableKitchens}
        />
      );
    }
  }

  const db = getDb();
  const restRow = db.prepare("SELECT * FROM restaurants WHERE slug = ? OR id = ?").get(slug, slug);
  if (!restRow) notFound();

  const restaurant = mapRestaurantRow(restRow);
  const categories = db
    .prepare("SELECT * FROM menu_categories WHERE restaurant_id = ? ORDER BY sort_order ASC")
    .all(restaurant.id)
    .map(mapMenuCategoryRow);
  const items = db
    .prepare("SELECT * FROM menu_items WHERE restaurant_id = ? ORDER BY is_bestseller DESC, name ASC")
    .all(restaurant.id)
    .map(mapMenuItemRow);
  const reviews = db
    .prepare(
      `SELECT rv.*, u.name AS user_name FROM reviews rv
       JOIN users u ON u.id = rv.user_id
       WHERE rv.restaurant_id = ?
       ORDER BY rv.created_at DESC LIMIT 20`
    )
    .all(restaurant.id)
    .map(mapReviewRow);
  const promos = db
    .prepare(
      `SELECT * FROM promo_codes WHERE is_active = 1 AND (restaurant_id IS NULL OR restaurant_id = ?) ORDER BY min_order_paise ASC`
    )
    .all(restaurant.id)
    .map(mapPromoRow);

  return (
    <RestaurantDetailView
      restaurant={restaurant}
      categories={categories}
      items={items}
      reviews={reviews}
      promos={promos}
      comparableKitchens={[]}
    />
  );
}
