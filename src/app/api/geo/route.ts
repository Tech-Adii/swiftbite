import { NextResponse } from "next/server";
import {
  autocompleteBengaluruPlaces,
  checkRestaurantDeliveryZone,
  estimateRoadRoute,
  isGeoapifyConfigured,
  reverseGeocodePin,
} from "@/lib/geo";
import { mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const action = searchParams.get("action") || "autocomplete";

    if (action === "reverse") {
      const lat = Number(searchParams.get("lat"));
      const lng = Number(searchParams.get("lng"));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return NextResponse.json({ error: "Valid lat and lng are required." }, { status: 400 });
      }
      const res = await reverseGeocodePin(lat, lng);
      return NextResponse.json({
        ...res,
        geoapifyConfigured: isGeoapifyConfigured(),
      });
    }

    if (action === "route") {
      const fromLat = Number(searchParams.get("fromLat"));
      const fromLng = Number(searchParams.get("fromLng"));
      const toLat = Number(searchParams.get("toLat"));
      const toLng = Number(searchParams.get("toLng"));
      if (
        !Number.isFinite(fromLat) ||
        !Number.isFinite(fromLng) ||
        !Number.isFinite(toLat) ||
        !Number.isFinite(toLng)
      ) {
        return NextResponse.json({ error: "Route coordinates are required." }, { status: 400 });
      }
      const route = await estimateRoadRoute(fromLat, fromLng, toLat, toLng);
      return NextResponse.json(route);
    }

    const q = searchParams.get("q") || "";
    const auto = await autocompleteBengaluruPlaces(q);
    return NextResponse.json({
      ...auto,
      geoapifyConfigured: isGeoapifyConfigured(),
    });
  } catch (err) {
    console.error("GET /api/geo error:", err);
    return NextResponse.json({ error: "Location lookup failed." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      lat?: number;
      lng?: number;
      restaurantId?: string;
    };

    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return NextResponse.json({ error: "Valid pin coordinates (lat, lng) are required." }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Database unavailable." }, { status: 500 });
    }

    let query = supabase
      .from("sb_restaurants")
      .select("*")
      .eq("status", "approved")
      .order("rating", { ascending: false });

    if (body.restaurantId) {
      query = query.eq("id", body.restaurantId);
    }

    const { data: rows } = await query;
    const restaurants = (rows || []).map((r) => mapSbRestaurant(r as Record<string, unknown>));

    const checks = restaurants.map((r) => checkRestaurantDeliveryZone(lat, lng, r));

    // Estimate actual road distance & travel time for the top 3 eligible kitchens
    const eligible = checks.filter((c) => c.deliverable).slice(0, 3);
    await Promise.all(
      eligible.map(async (item) => {
        const rest = restaurants.find((r) => r.id === item.restaurantId);
        if (!rest) return;
        const route = await estimateRoadRoute(rest.lat, rest.lng, lat, lng, rest.busyExtraMins);
        item.estRoadKm = route.distanceKm;
        item.estTravelMins = route.durationMins;
      })
    );

    const addressSummary = await reverseGeocodePin(lat, lng);

    return NextResponse.json({
      pin: { lat, lng },
      addressSummary,
      results: checks,
      deliverableCount: checks.filter((c) => c.deliverable && c.isOpen).length,
      pickupCount: checks.filter((c) => !c.deliverable && c.supportsPickup).length,
      geoapifyConfigured: isGeoapifyConfigured(),
    });
  } catch (err) {
    console.error("POST /api/geo error:", err);
    return NextResponse.json({ error: "Delivery zone check failed." }, { status: 500 });
  }
}
