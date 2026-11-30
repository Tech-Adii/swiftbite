import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbRestaurant } from "@/lib/supabase/helpers";

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to register your restaurant." }, { status: 401 });
    }

    const body = (await req.json()) as {
      name?: string;
      description?: string;
      cuisines?: string[];
      area?: string;
      address?: string;
      isPureVeg?: boolean;
      supportsPickup?: boolean;
      deliveryRadiusKm?: number;
    };

    const name = (body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Kitchen name is required." }, { status: 400 });

    const id = makeId("rest");
    const slug = `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${id.slice(-4)}`;

    const { data: created, error } = await ctx.supabase
      .from("sb_restaurants")
      .insert({
        id,
        owner_id: ctx.user.id,
        slug,
        name,
        description: (body.description || "Freshly prepared artisan meals made to order.").trim(),
        cuisines_json: body.cuisines?.length ? body.cuisines : ["Indian", "Fusion"],
        cover_image: "/images/rest-spice-route.jpg",
        area: (body.area || "Indiranagar").trim(),
        city: "Bengaluru",
        address: (body.address || "100 Feet Road, Indiranagar").trim(),
        lat: 12.9718,
        lng: 77.6412,
        rating: 4.8,
        review_count: 1,
        avg_delivery_mins: 25,
        delivery_fee_paise: 2900,
        min_order_paise: 14900,
        cost_for_two_paise: 55000,
        is_pure_veg: Boolean(body.isPureVeg),
        is_open: true,
        status: "approved",
        commission_bps: 1800,
        offer_banner: "New Partner • Use SWIFT50",
        delivery_radius_km: Number(body.deliveryRadiusKm || 6.0),
        supports_pickup: body.supportsPickup !== false,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await ctx.supabase.from("sb_menu_categories").insert({
      id: makeId("cat"),
      restaurant_id: id,
      name: "Chef Specials",
      sort_order: 1,
    });

    return NextResponse.json({ restaurant: mapSbRestaurant(created as Record<string, unknown>) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/partner/restaurant error:", err);
    return NextResponse.json({ error: "Failed to register kitchen." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      restaurantId?: string;
      isOpen?: boolean;
      avgDeliveryMins?: number;
      minOrderRupees?: number;
      offerBanner?: string;
      busyExtraMins?: number;
      scheduledSlotsEnabled?: boolean;
      nextOpenAt?: string;
      supportsPickup?: boolean;
      pickupInstructions?: string;
    };

    if (!body.restaurantId) {
      return NextResponse.json({ error: "restaurantId is required." }, { status: 400 });
    }

    const { data: row } = await ctx.supabase
      .from("sb_restaurants")
      .select("*")
      .eq("id", body.restaurantId)
      .eq("owner_id", ctx.user.id)
      .maybeSingle();
    if (!row) return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });

    const { data: updated, error } = await ctx.supabase
      .from("sb_restaurants")
      .update({
        is_open: body.isOpen !== undefined ? body.isOpen : Boolean(row.is_open),
        avg_delivery_mins:
          body.avgDeliveryMins !== undefined ? Math.max(10, Math.round(body.avgDeliveryMins)) : Number(row.avg_delivery_mins),
        min_order_paise:
          body.minOrderRupees !== undefined ? Math.max(0, Math.round(body.minOrderRupees * 100)) : Number(row.min_order_paise),
        offer_banner: body.offerBanner !== undefined ? body.offerBanner.trim() : String(row.offer_banner || ""),
        busy_extra_mins:
          body.busyExtraMins !== undefined
            ? Math.max(0, Math.min(45, Math.round(body.busyExtraMins)))
            : Number(row.busy_extra_mins || 0),
        scheduled_slots_enabled:
          body.scheduledSlotsEnabled !== undefined
            ? body.scheduledSlotsEnabled
            : Boolean(row.scheduled_slots_enabled),
        next_open_at:
          body.nextOpenAt !== undefined ? body.nextOpenAt.trim() : String(row.next_open_at || ""),
        supports_pickup:
          body.supportsPickup !== undefined ? body.supportsPickup : Boolean(row.supports_pickup),
        pickup_instructions:
          body.pickupInstructions !== undefined
            ? body.pickupInstructions.trim()
            : String(row.pickup_instructions || ""),
      })
      .eq("id", body.restaurantId)
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ restaurant: mapSbRestaurant(updated as Record<string, unknown>) });
  } catch (err) {
    console.error("PATCH /api/partner/restaurant error:", err);
    return NextResponse.json({ error: "Failed to update store settings." }, { status: 500 });
  }
}
