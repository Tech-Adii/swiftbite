import { NextResponse } from "next/server";
import { checkRestaurantDeliveryZone, estimateRoadRoute } from "@/lib/geo";
import { calculateUnitPricePaise, computeOrderQuote } from "@/lib/pricing";
import { createRazorpayOrder, getRazorpayConfig } from "@/lib/razorpay";
import { makeId } from "@/lib/server-helpers";
import {
  getActiveSessionContext,
  getFullSupabaseOrder,
  mapSbOrder,
  mapSbPromo,
  mapSbRestaurant,
} from "@/lib/supabase/helpers";
import type { FulfillmentType, ModifierGroup, OrderStatus, PaymentMethod, SelectedModifier } from "@/lib/types";

export const dynamic = "force-dynamic";

async function logCheckoutFailure(
  ctx: Awaited<ReturnType<typeof getActiveSessionContext>>,
  params: { restaurantId?: string; neighborhood?: string; errorMessage: string }
) {
  try {
    if (ctx.mode !== "supabase") return;
    await ctx.supabase.from("sb_analytics_events").insert({
      id: makeId("ana"),
      event_type: "checkout_failure",
      user_id: ctx.user.id,
      restaurant_id: params.restaurantId || null,
      neighborhood: params.neighborhood || "",
      error_message: params.errorMessage.slice(0, 200),
    });
  } catch {
    // non-fatal
  }
}

export async function GET() {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ orders: [] });

    const { data: rows } = await ctx.supabase
      .from("sb_orders")
      .select("*, sb_restaurants(name, slug, cover_image, area, address, lat, lng, pickup_instructions), sb_order_items(*)")
      .eq("user_id", ctx.user.id)
      .order("created_at", { ascending: false });

    const orders = (rows || []).map((row) => {
      const order = mapSbOrder(row as Record<string, unknown>);
      const rawItems = (row as { sb_order_items?: Array<Record<string, unknown>> }).sb_order_items || [];
      order.items = rawItems.map((ir) => ({
        id: String(ir.id),
        orderId: String(ir.order_id),
        menuItemId: String(ir.menu_item_id),
        itemName: String(ir.item_name),
        dietaryTag: ir.dietary_tag as "veg" | "non_veg" | "vegan" | "egg",
        quantity: Number(ir.quantity),
        unitPricePaise: Number(ir.unit_price_paise),
        selectedModifiers: Array.isArray(ir.selected_modifiers_json)
          ? (ir.selected_modifiers_json as SelectedModifier[])
          : [],
        totalPaise: Number(ir.total_paise),
        notes: String(ir.notes || ""),
      }));
      return order;
    });

    return NextResponse.json({ orders });
  } catch (err) {
    console.error("GET /api/orders error:", err);
    return NextResponse.json({ error: "Failed to load orders." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Please sign in before placing an order." }, { status: 401 });
    }

    const body = (await req.json()) as {
      restaurantId?: string;
      groupCartId?: string | null;
      fulfillmentType?: FulfillmentType;
      items?: Array<{
        menuItemId: string;
        quantity: number;
        selectedModifiers?: SelectedModifier[];
        notes?: string;
      }>;
      promoCode?: string | null;
      tipPaise?: number;
      useWallet?: boolean;
      paymentMethod?: PaymentMethod;
      deliveryAddress?: {
        label?: string;
        recipientName?: string;
        phone?: string;
        line1: string;
        line2?: string;
        landmark?: string;
        gateName?: string;
        deliveryNote?: string;
        pinConfirmed?: boolean;
        city: string;
        pincode: string;
        lat?: number;
        lng?: number;
      };
      deliveryInstructions?: string;
      scheduledFor?: string | null;
    };

    const fulfillmentType: FulfillmentType = body.fulfillmentType === "pickup" ? "pickup" : "delivery";

    if (!body.restaurantId || !Array.isArray(body.items) || body.items.length === 0) {
      await logCheckoutFailure(ctx, { errorMessage: "Missing restaurant or items" });
      return NextResponse.json({ error: "Restaurant and at least one dish are required." }, { status: 400 });
    }
    if (fulfillmentType === "delivery" && (!body.deliveryAddress?.line1 || !body.deliveryAddress?.pincode)) {
      await logCheckoutFailure(ctx, { restaurantId: body.restaurantId, errorMessage: "Missing delivery address" });
      return NextResponse.json({ error: "Delivery address is required." }, { status: 400 });
    }

    const { data: sbRest } = await ctx.supabase
      .from("sb_restaurants")
      .select("*")
      .eq("id", body.restaurantId)
      .eq("status", "approved")
      .maybeSingle();

    if (!sbRest) {
      await logCheckoutFailure(ctx, { restaurantId: body.restaurantId, errorMessage: "Restaurant not found" });
      return NextResponse.json({ error: "Restaurant not found." }, { status: 404 });
    }
    const restaurant = mapSbRestaurant(sbRest as Record<string, unknown>);
    if (!restaurant.isOpen) {
      const msg = restaurant.nextOpenAt
        ? `${restaurant.name} is closed. Reopens ${restaurant.nextOpenAt}.`
        : `${restaurant.name} is temporarily closed.`;
      await logCheckoutFailure(ctx, { restaurantId: restaurant.id, neighborhood: restaurant.area, errorMessage: msg });
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    if (body.scheduledFor && !restaurant.scheduledSlotsEnabled) {
      const msg = `${restaurant.name} has paused scheduled delivery slots during busy hours. Please choose Express Delivery or Self Pickup.`;
      await logCheckoutFailure(ctx, { restaurantId: restaurant.id, neighborhood: restaurant.area, errorMessage: msg });
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    if (fulfillmentType === "pickup" && !restaurant.supportsPickup) {
      return NextResponse.json({ error: `${restaurant.name} currently supports delivery only.` }, { status: 400 });
    }

    let roadDistanceKm: number | null = null;
    let roadDurationMins: number | null = null;
    const addrLat = Number(body.deliveryAddress?.lat);
    const addrLng = Number(body.deliveryAddress?.lng);

    if (fulfillmentType === "delivery" && Number.isFinite(addrLat) && Number.isFinite(addrLng)) {
      const zone = checkRestaurantDeliveryZone(addrLat, addrLng, restaurant);
      if (!zone.deliverable) {
        const msg = `${restaurant.name} delivers up to ${zone.deliveryRadiusKm} km (your pin is ${zone.distanceKm} km away). Switch to Self Pickup to order!`;
        await logCheckoutFailure(ctx, {
          restaurantId: restaurant.id,
          neighborhood: body.deliveryAddress?.city || restaurant.area,
          errorMessage: msg,
        });
        return NextResponse.json({ error: msg, code: "OUTSIDE_DELIVERY_ZONE" }, { status: 400 });
      }
      const route = await estimateRoadRoute(
        restaurant.lat,
        restaurant.lng,
        addrLat,
        addrLng,
        restaurant.busyExtraMins
      );
      roadDistanceKm = route.distanceKm;
      roadDurationMins = route.durationMins;
    }

    const { data: sbMenuRows } = await ctx.supabase
      .from("sb_menu_items")
      .select("*")
      .eq("restaurant_id", restaurant.id)
      .eq("is_available", true);
    const menuMap = new Map((sbMenuRows || []).map((m) => [String(m.id), m]));

    const resolvedItems: Array<{
      menuItemId: string;
      itemName: string;
      dietaryTag: string;
      quantity: number;
      unitPricePaise: number;
      selectedModifiers: SelectedModifier[];
      totalPaise: number;
      notes: string;
    }> = [];

    for (const reqItem of body.items) {
      const sbMi = menuMap.get(reqItem.menuItemId);
      if (!sbMi) {
        const msg = "One or more selected dishes are unavailable.";
        await logCheckoutFailure(ctx, { restaurantId: restaurant.id, neighborhood: restaurant.area, errorMessage: msg });
        return NextResponse.json({ error: msg }, { status: 400 });
      }
      const groups = Array.isArray(sbMi.modifier_groups_json)
        ? (sbMi.modifier_groups_json as ModifierGroup[])
        : [];
      const validatedMods: SelectedModifier[] = [];
      for (const sel of reqItem.selectedModifiers || []) {
        const grp = groups.find((g) => g.id === sel.groupId);
        const opt = grp?.options.find((o) => o.id === sel.optionId);
        if (grp && opt) {
          validatedMods.push({
            groupId: grp.id,
            groupTitle: grp.title,
            optionId: opt.id,
            optionName: opt.name,
            pricePaise: opt.pricePaise,
          });
        }
      }
      const qty = Math.max(1, Math.min(25, Math.round(reqItem.quantity || 1)));
      const unitPricePaise = calculateUnitPricePaise(Number(sbMi.price_paise), validatedMods);
      resolvedItems.push({
        menuItemId: String(sbMi.id),
        itemName: String(sbMi.name),
        dietaryTag: String(sbMi.dietary_tag),
        quantity: qty,
        unitPricePaise,
        selectedModifiers: validatedMods,
        totalPaise: unitPricePaise * qty,
        notes: (reqItem.notes || "").trim(),
      });
    }

    let promo = null;
    if (body.promoCode) {
      const { data: sbPromo } = await ctx.supabase
        .from("sb_promo_codes")
        .select("*")
        .ilike("code", body.promoCode.trim().toUpperCase())
        .maybeSingle();
      if (sbPromo) promo = mapSbPromo(sbPromo as Record<string, unknown>);
    }

    const currentWalletPaise = ctx.user.walletBalancePaise;
    const quote = computeOrderQuote({
      items: resolvedItems,
      restaurant,
      promo,
      tipPaise: body.tipPaise || 0,
      useWallet: Boolean(body.useWallet),
      walletBalancePaise: currentWalletPaise,
      fulfillmentType,
    });

    if (quote.subtotalPaise < restaurant.minOrderPaise) {
      const msg = `Minimum order for ${restaurant.name} is ₹${Math.ceil(restaurant.minOrderPaise / 100)}.`;
      await logCheckoutFailure(ctx, { restaurantId: restaurant.id, neighborhood: restaurant.area, errorMessage: msg });
      return NextResponse.json({ error: msg }, { status: 400 });
    }

    const paymentMethod: PaymentMethod = body.paymentMethod || "cod";
    if (paymentMethod === "wallet" && quote.payablePaise > currentWalletPaise) {
      const msg = "Insufficient SwiftWallet balance.";
      await logCheckoutFailure(ctx, { restaurantId: restaurant.id, neighborhood: restaurant.area, errorMessage: msg });
      return NextResponse.json(
        { error: "Insufficient SwiftWallet balance. Top up your wallet or pay on delivery." },
        { status: 400 }
      );
    }

    let finalWalletUsedPaise = quote.walletUsedPaise;
    let finalPayablePaise = quote.payablePaise;
    if (paymentMethod === "wallet") {
      finalWalletUsedPaise = quote.grossTotalPaise;
      finalPayablePaise = 0;
    }

    const requiresRazorpay = paymentMethod === "razorpay" && finalPayablePaise > 0;
    if (requiresRazorpay && !getRazorpayConfig().isLiveTestMode) {
      await logCheckoutFailure(ctx, {
        restaurantId: restaurant.id,
        neighborhood: restaurant.area,
        errorMessage: "Razorpay keys not configured",
      });
      return NextResponse.json(
        { error: "Razorpay keys are not configured in razorpay-keys.json yet." },
        { status: 400 }
      );
    }

    const orderId = makeId("ord");
    const orderNumber = `SB-${Math.floor(3000 + Math.random() * 6900)}`;
    const deliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    const pickupCode = fulfillmentType === "pickup" ? `PK-${Math.floor(100 + Math.random() * 899)}` : null;
    const nowIso = new Date().toISOString();
    const totalMins =
      fulfillmentType === "pickup"
        ? Math.max(15, 18 + restaurant.busyExtraMins)
        : roadDurationMins || restaurant.avgDeliveryMins + restaurant.busyExtraMins;
    const etaIso = body.scheduledFor
      ? body.scheduledFor
      : new Date(Date.now() + totalMins * 60_000).toISOString();

    const initialStatus: OrderStatus = requiresRazorpay ? "pending_payment" : "placed";
    const initialPaymentStatus = finalPayablePaise === 0 ? "paid" : "pending";

    let razorpayOrderData: Awaited<ReturnType<typeof createRazorpayOrder>> | null = null;
    if (requiresRazorpay) {
      razorpayOrderData = await createRazorpayOrder({
        amountPaise: finalPayablePaise,
        receipt: orderNumber,
        notes: {
          orderId,
          orderNumber,
          restaurantId: restaurant.id,
          userId: ctx.user.id,
        },
      });
    }

    if (finalWalletUsedPaise > 0) {
      const nextWallet = Math.max(0, currentWalletPaise - finalWalletUsedPaise);
      await ctx.supabase
        .from("sb_profiles")
        .update({ wallet_balance_paise: nextWallet, updated_at: nowIso })
        .eq("id", ctx.user.id);
      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: ctx.user.id,
        type: "debit",
        amount_paise: finalWalletUsedPaise,
        description: `Applied SwiftWallet to Order #${orderNumber}`,
        reference_id: orderId,
      });
    }

    if (!requiresRazorpay && quote.earnedLoyaltyPoints > 0) {
      await ctx.supabase
        .from("sb_profiles")
        .update({
          loyalty_points: ctx.user.loyaltyPoints + quote.earnedLoyaltyPoints,
          updated_at: nowIso,
        })
        .eq("id", ctx.user.id);
    }

    const deliveryAddressJson =
      fulfillmentType === "pickup"
        ? {
            label: "Self Pickup",
            line1: restaurant.address,
            city: restaurant.city,
            pincode: "560038",
            lat: restaurant.lat,
            lng: restaurant.lng,
          }
        : body.deliveryAddress;

    const { error: orderErr } = await ctx.supabase.from("sb_orders").insert({
      id: orderId,
      order_number: orderNumber,
      user_id: ctx.user.id,
      restaurant_id: restaurant.id,
      group_cart_id: body.groupCartId || null,
      fulfillment_type: fulfillmentType,
      pickup_code: pickupCode,
      road_distance_km: roadDistanceKm,
      road_duration_mins: roadDurationMins,
      status: initialStatus,
      payment_method: paymentMethod,
      payment_status: initialPaymentStatus,
      razorpay_order_id: razorpayOrderData?.razorpayOrderId || null,
      subtotal_paise: quote.subtotalPaise,
      discount_paise: quote.discountPaise,
      delivery_fee_paise: quote.deliveryFeePaise,
      platform_fee_paise: quote.platformFeePaise,
      gst_paise: quote.gstPaise,
      tip_paise: quote.tipPaise,
      wallet_used_paise: finalWalletUsedPaise,
      total_paise: finalPayablePaise,
      promo_code: quote.discountPaise > 0 || quote.freeDeliveryApplied ? promo?.code || null : null,
      delivery_address_json: deliveryAddressJson,
      delivery_instructions: (body.deliveryInstructions || "").trim(),
      scheduled_for: body.scheduledFor || null,
      delivery_otp: deliveryOtp,
      rider_lat: restaurant.lat,
      rider_lng: restaurant.lng,
      estimated_delivery_at: etaIso,
    });

    if (orderErr) {
      await logCheckoutFailure(ctx, { restaurantId: restaurant.id, errorMessage: orderErr.message });
      return NextResponse.json({ error: orderErr.message }, { status: 400 });
    }

    await ctx.supabase.from("sb_order_items").insert(
      resolvedItems.map((it) => ({
        id: makeId("oi"),
        order_id: orderId,
        menu_item_id: it.menuItemId,
        item_name: it.itemName,
        dietary_tag: it.dietaryTag,
        quantity: it.quantity,
        unit_price_paise: it.unitPricePaise,
        selected_modifiers_json: it.selectedModifiers,
        total_paise: it.totalPaise,
        notes: it.notes,
      }))
    );

    if (!requiresRazorpay) {
      await ctx.supabase.from("sb_order_events").insert({
        id: makeId("ev"),
        order_id: orderId,
        status: "placed",
        title: fulfillmentType === "pickup" ? "Pickup Order Placed" : "Order Placed",
        description:
          fulfillmentType === "pickup"
            ? `Show collection code ${pickupCode} at the kitchen pickup counter.`
            : paymentMethod === "cod"
            ? "Cash / UPI on Delivery confirmed. Sent to restaurant kitchen."
            : "Paid seamlessly via SwiftWallet. Sent to restaurant kitchen.",
        actor_role: "customer",
      });
      if (body.groupCartId) {
        await ctx.supabase
          .from("sb_group_carts")
          .update({ status: "checked_out" })
          .eq("id", body.groupCartId);
      }
    }

    const fullOrder = await getFullSupabaseOrder(ctx.supabase, orderId);
    return NextResponse.json({ order: fullOrder, razorpayOrder: razorpayOrderData }, { status: 201 });
  } catch (err) {
    console.error("POST /api/orders error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create order." },
      { status: 500 }
    );
  }
}
