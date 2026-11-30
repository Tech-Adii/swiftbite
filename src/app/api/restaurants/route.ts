import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { checkRestaurantDeliveryZone } from "@/lib/geo";
import {
  estimateAllInDishTotalPaise,
  estimateDinnerForTwoAllInPaise,
} from "@/lib/pricing";
import { mapMenuItemRow, mapPromoRow, mapRestaurantRow } from "@/lib/server-helpers";
import { mapSbMenuItem, mapSbPromo, mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const db = getDb();
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const cuisine = (searchParams.get("cuisine") || "").trim().toLowerCase();
    const vegOnly = searchParams.get("veg") === "true";
    const minRating = Number(searchParams.get("minRating") || "0");
    const maxTime = Number(searchParams.get("maxTime") || "0");
    const sort = searchParams.get("sort") || "relevance";
    const collection = (searchParams.get("collection") || "").trim();
    const budget = (searchParams.get("budget") || "").trim(); // 'under_250' | 'under_600_two'
    const pinLatStr = searchParams.get("pinLat");
    const pinLngStr = searchParams.get("pinLng");
    const pinLat = pinLatStr ? Number(pinLatStr) : NaN;
    const pinLng = pinLngStr ? Number(pinLngStr) : NaN;
    const hasPin = Number.isFinite(pinLat) && Number.isFinite(pinLng);

    let restaurants: ReturnType<typeof mapRestaurantRow>[] = [];
    let promos: ReturnType<typeof mapPromoRow>[] = [];
    let matchingDishes: Array<
      ReturnType<typeof mapMenuItemRow> & {
        restaurantName: string;
        restaurantSlug: string;
        estimatedAllInPaise: number;
      }
    > = [];

    const supabase = await createSupabaseServerClient();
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

    const restById = new Map(restaurants.map((r) => [r.id, r]));

    if (vegOnly) restaurants = restaurants.filter((r) => r.isPureVeg);
    if (minRating > 0) restaurants = restaurants.filter((r) => r.rating >= minRating);
    if (maxTime > 0) restaurants = restaurants.filter((r) => r.avgDeliveryMins + r.busyExtraMins <= maxTime);
    if (cuisine && cuisine !== "all") {
      restaurants = restaurants.filter((r) =>
        r.cuisines.some((c) => c.toLowerCase().includes(cuisine))
      );
    }
    if (collection === "fast") restaurants = restaurants.filter((r) => r.avgDeliveryMins + r.busyExtraMins <= 25);
    else if (collection === "pure_veg") restaurants = restaurants.filter((r) => r.isPureVeg);
    else if (collection === "offers") restaurants = restaurants.filter((r) => Boolean(r.offerBanner));
    else if (collection === "budget") {
      restaurants = restaurants.filter(
        (r) => estimateDinnerForTwoAllInPaise(r.costForTwoPaise, r.deliveryFeePaise) <= 60000
      );
    }

    if (budget === "under_600_two") {
      restaurants = restaurants.filter(
        (r) => estimateDinnerForTwoAllInPaise(r.costForTwoPaise, r.deliveryFeePaise) <= 60000
      );
    }

    if (q || budget === "under_250") {
      if (supabase) {
        let dishQ = supabase
          .from("sb_menu_items")
          .select("*, sb_restaurants!inner(id, name, slug, status, delivery_fee_paise, is_open)")
          .eq("is_available", true)
          .eq("sb_restaurants.status", "approved");

        if (q) {
          dishQ = dishQ.or(`name.ilike.%${q}%,description.ilike.%${q}%`);
        }
        if (budget === "under_250") {
          dishQ = dishQ.lte("price_paise", 24000).order("price_paise", { ascending: true });
        } else {
          dishQ = dishQ.limit(12);
        }

        const { data: sbDishes } = await dishQ;
        if (sbDishes) {
          matchingDishes = sbDishes
            .map((d) => {
              const rest = d.sb_restaurants as {
                id: string;
                name: string;
                slug: string;
                delivery_fee_paise: number;
                is_open: boolean;
              };
              const mapped = mapSbMenuItem(d as Record<string, unknown>);
              const estAllIn = estimateAllInDishTotalPaise(
                mapped.pricePaise,
                Number(rest.delivery_fee_paise || 2900)
              );
              return {
                ...mapped,
                restaurantName: rest.name,
                restaurantSlug: rest.slug,
                estimatedAllInPaise: estAllIn,
                kitchenOpen: rest.is_open,
              };
            })
            .filter((d) => (budget === "under_250" ? d.estimatedAllInPaise <= 25000 && d.kitchenOpen : true))
            .slice(0, 12);
        }
      }

      if (matchingDishes.length === 0) {
        const dishRows = db
          .prepare(
            `SELECT mi.*, r.name AS restaurant_name, r.slug AS restaurant_slug, r.delivery_fee_paise
             FROM menu_items mi
             JOIN restaurants r ON r.id = mi.restaurant_id
             WHERE r.status = 'approved' AND mi.is_available = 1
             LIMIT 24`
          )
          .all();
        matchingDishes = dishRows
          .map((dr) => {
            const m = mapMenuItemRow(dr);
            return {
              ...m,
              restaurantName: String(dr.restaurant_name),
              restaurantSlug: String(dr.restaurant_slug),
              estimatedAllInPaise: estimateAllInDishTotalPaise(m.pricePaise, Number(dr.delivery_fee_paise || 2900)),
            };
          })
          .filter((d) =>
            q
              ? d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q)
              : true
          )
          .filter((d) => (budget === "under_250" ? d.estimatedAllInPaise <= 25000 : true))
          .slice(0, 12);
      }

      if (budget === "under_250" && matchingDishes.length > 0) {
        const allowedRests = new Set(matchingDishes.map((d) => d.restaurantId));
        restaurants = restaurants.filter((r) => allowedRests.has(r.id));
      } else if (q) {
        const restaurantIdsFromDishes = new Set(matchingDishes.map((d) => d.restaurantId));
        restaurants = restaurants.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.area.toLowerCase().includes(q) ||
            r.cuisines.some((c) => c.toLowerCase().includes(q)) ||
            restaurantIdsFromDishes.has(r.id)
        );
      }
    }

    const zoneMap: Record<string, ReturnType<typeof checkRestaurantDeliveryZone>> = {};
    if (hasPin) {
      for (const r of restById.values()) {
        zoneMap[r.id] = checkRestaurantDeliveryZone(pinLat, pinLng, r);
      }
    }

    if (sort === "delivery_time") {
      restaurants.sort((a, b) => a.avgDeliveryMins + a.busyExtraMins - (b.avgDeliveryMins + b.busyExtraMins));
    } else if (sort === "rating") restaurants.sort((a, b) => b.rating - a.rating);
    else if (sort === "cost_low") restaurants.sort((a, b) => a.costForTwoPaise - b.costForTwoPaise);
    else if (sort === "cost_high") restaurants.sort((a, b) => b.costForTwoPaise - a.costForTwoPaise);
    else {
      // Keep open kitchens prioritized over temporarily paused ones in relevance order
      restaurants.sort((a, b) => Number(b.isOpen) - Number(a.isOpen) || b.rating - a.rating);
    }

    return NextResponse.json({
      restaurants,
      matchingDishes,
      promos,
      zoneMap,
    });
  } catch (err) {
    console.error("GET /api/restaurants error:", err);
    return NextResponse.json({ error: "Failed to load restaurants." }, { status: 500 });
  }
}
