import crypto from "node:crypto";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Address,
  DietaryTag,
  FulfillmentType,
  GroupCart,
  GroupCartItem,
  MenuCategory,
  MenuItem,
  ModifierGroup,
  NotificationPrefs,
  Order,
  OrderEvent,
  OrderItem,
  OrderMessage,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PromoCode,
  ReadyParticipantState,
  Restaurant,
  RestaurantStatus,
  Review,
  SelectedModifier,
  SplitMode,
  UserRole,
  UserSummary,
  WalletTransaction,
} from "@/lib/types";

export function isAdminEmail(email: string | undefined | null): boolean {
  if (!email) return false;
  const list = (process.env.ADMIN_EMAILS || "adithyakulkarni93@gmail.com")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.trim().toLowerCase());
}

export function normalizeNotifPrefs(raw: unknown): NotificationPrefs {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<NotificationPrefs>;
  return {
    kitchenAccepted: obj.kitchenAccepted !== false,
    etaChanged: obj.etaChanged !== false,
    riderArrived: obj.riderArrived !== false,
  };
}

export async function ensureSupabaseProfile(
  supabase: SupabaseClient,
  sbUser: User
): Promise<UserSummary> {
  const { data: existing } = await supabase
    .from("sb_profiles")
    .select("*")
    .eq("id", sbUser.id)
    .maybeSingle();

  const effectiveAdmin = isAdminEmail(sbUser.email);

  if (existing) {
    return {
      id: String(existing.id),
      name: String(existing.full_name || sbUser.email?.split("@")[0] || "SwiftBite Diner"),
      email: String(existing.email || sbUser.email || ""),
      phone: String(existing.phone || "+91 98000 00000"),
      role: effectiveAdmin ? "admin" : ((existing.role as UserRole) || "customer"),
      walletBalancePaise: Number(existing.wallet_balance_paise ?? 50000),
      loyaltyPoints: Number(existing.loyalty_points ?? 100),
      notificationPrefs: normalizeNotifPrefs(existing.notification_prefs_json),
      createdAt: String(existing.created_at),
    };
  }

  const fullName = String(
    sbUser.user_metadata?.full_name ||
      sbUser.user_metadata?.name ||
      sbUser.email?.split("@")[0] ||
      "SwiftBite Diner"
  );
  const avatarUrl = sbUser.user_metadata?.avatar_url
    ? String(sbUser.user_metadata.avatar_url)
    : null;

  const { data: inserted, error } = await supabase
    .from("sb_profiles")
    .insert({
      id: sbUser.id,
      email: sbUser.email || "",
      full_name: fullName,
      phone: String(sbUser.phone || "+91 98000 00000"),
      avatar_url: avatarUrl,
      role: "customer",
      wallet_balance_paise: 50000,
      loyalty_points: 100,
      notification_prefs_json: { kitchenAccepted: true, etaChanged: true, riderArrived: true },
    })
    .select("*")
    .single();

  if (!error && inserted) {
    await supabase.from("sb_wallet_transactions").insert({
      id: `wtx_${Date.now()}`,
      user_id: sbUser.id,
      type: "cashback",
      amount_paise: 50000,
      description: "SwiftBite Welcome Wallet Credit",
      reference_id: "welcome_bonus",
    });

    await supabase.from("sb_addresses").insert({
      id: `addr_${sbUser.id.slice(0, 8)}`,
      user_id: sbUser.id,
      label: "Home",
      recipient_name: fullName,
      phone: "+91 98000 00000",
      line1: "100 Feet Road, Indiranagar",
      line2: "HAL 2nd Stage",
      landmark: "Near Metro Station",
      gate_name: "Main Gate",
      pin_confirmed: true,
      city: "Bengaluru",
      pincode: "560038",
      lat: 12.9784,
      lng: 77.6408,
      is_default: true,
    });

    return {
      id: String(inserted.id),
      name: String(inserted.full_name),
      email: String(inserted.email),
      phone: String(inserted.phone),
      role: effectiveAdmin ? "admin" : ((inserted.role as UserRole) || "customer"),
      walletBalancePaise: Number(inserted.wallet_balance_paise),
      loyaltyPoints: Number(inserted.loyalty_points),
      notificationPrefs: normalizeNotifPrefs(inserted.notification_prefs_json),
      createdAt: String(inserted.created_at),
    };
  }

  return {
    id: sbUser.id,
    name: fullName,
    email: sbUser.email || "",
    phone: "+91 98000 00000",
    role: effectiveAdmin ? "admin" : "customer",
    walletBalancePaise: 50000,
    loyaltyPoints: 100,
    notificationPrefs: { kitchenAccepted: true, etaChanged: true, riderArrived: true },
    createdAt: sbUser.created_at || new Date().toISOString(),
  };
}

export type ActiveSessionContext =
  | {
      mode: "supabase";
      supabase: SupabaseClient;
      sbUser: User;
      user: UserSummary;
    }
  | {
      mode: "guest";
      user: null;
    };

export async function getActiveSessionContext(): Promise<ActiveSessionContext> {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    try {
      const {
        data: { user: sbUser },
      } = await supabase.auth.getUser();
      if (sbUser) {
        const profile = await ensureSupabaseProfile(supabase, sbUser);
        return { mode: "supabase", supabase, sbUser, user: profile };
      }
    } catch {
      // unauthenticated
    }
  }

  return { mode: "guest", user: null };
}

export async function sendOrderNotification(
  supabase: SupabaseClient,
  params: {
    userId: string;
    orderId: string;
    notifType: "kitchen_accepted" | "eta_changed" | "rider_arrived";
    title: string;
    body: string;
  }
) {
  try {
    const { data: prof } = await supabase
      .from("sb_profiles")
      .select("notification_prefs_json")
      .eq("id", params.userId)
      .maybeSingle();

    const prefs = normalizeNotifPrefs(prof?.notification_prefs_json);
    if (params.notifType === "kitchen_accepted" && !prefs.kitchenAccepted) return;
    if (params.notifType === "eta_changed" && !prefs.etaChanged) return;
    if (params.notifType === "rider_arrived" && !prefs.riderArrived) return;

    await supabase.from("sb_order_notifications").insert({
      id: `ntf_${crypto.randomBytes(6).toString("hex")}`,
      user_id: params.userId,
      order_id: params.orderId,
      notif_type: params.notifType,
      title: params.title,
      body: params.body,
      is_read: false,
    });
  } catch {
    // ignore non-critical notification failures
  }
}

export function mapSbRestaurant(row: Record<string, unknown>): Restaurant {
  return {
    id: String(row.id),
    ownerId: row.owner_id ? String(row.owner_id) : "",
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description),
    cuisines: Array.isArray(row.cuisines_json) ? (row.cuisines_json as string[]) : [],
    coverImage: String(row.cover_image),
    area: String(row.area),
    city: String(row.city),
    address: String(row.address),
    lat: Number(row.lat),
    lng: Number(row.lng),
    rating: Number(row.rating),
    reviewCount: Number(row.review_count),
    avgDeliveryMins: Number(row.avg_delivery_mins),
    deliveryFeePaise: Number(row.delivery_fee_paise),
    minOrderPaise: Number(row.min_order_paise),
    costForTwoPaise: Number(row.cost_for_two_paise),
    isPureVeg: Boolean(row.is_pure_veg),
    isOpen: Boolean(row.is_open),
    status: row.status as RestaurantStatus,
    commissionBps: Number(row.commission_bps),
    offerBanner: String(row.offer_banner || ""),
    deliveryRadiusKm: row.delivery_radius_km !== undefined ? Number(row.delivery_radius_km) : 6.0,
    supportsPickup: row.supports_pickup !== undefined ? Boolean(row.supports_pickup) : true,
    pickupInstructions: String(
      row.pickup_instructions || "Collect at the main counter with your pickup code."
    ),
    openingHoursText: String(row.opening_hours_text || "10:30 AM - 11:30 PM"),
    nextOpenAt: String(row.next_open_at || ""),
    busyExtraMins: row.busy_extra_mins !== undefined ? Number(row.busy_extra_mins) : 0,
    scheduledSlotsEnabled:
      row.scheduled_slots_enabled !== undefined ? Boolean(row.scheduled_slots_enabled) : true,
  };
}

export function mapSbMenuCategory(row: Record<string, unknown>): MenuCategory {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    sortOrder: Number(row.sort_order),
  };
}

export function mapSbMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    categoryId: String(row.category_id),
    name: String(row.name),
    description: String(row.description),
    pricePaise: Number(row.price_paise),
    imageUrl: String(row.image_url),
    dietaryTag: row.dietary_tag as DietaryTag,
    spiceLevel: Number(row.spice_level),
    isBestseller: Boolean(row.is_bestseller),
    isAvailable: Boolean(row.is_available),
    prepMins: Number(row.prep_mins),
    calories: Number(row.calories),
    modifierGroups: Array.isArray(row.modifier_groups_json)
      ? (row.modifier_groups_json as ModifierGroup[])
      : [],
    portionSize: row.portion_size ? String(row.portion_size) : "",
    ingredients: row.ingredients ? String(row.ingredients) : "",
    allergens: Array.isArray(row.allergens_json) ? (row.allergens_json as string[]) : [],
  };
}

export function mapSbPromo(row: Record<string, unknown>): PromoCode {
  return {
    id: String(row.id),
    code: String(row.code),
    title: String(row.title),
    description: String(row.description),
    discountType: row.discount_type as "percent" | "flat",
    discountValue: Number(row.discount_value),
    maxDiscountPaise: Number(row.max_discount_paise),
    minOrderPaise: Number(row.min_order_paise),
    restaurantId: row.restaurant_id ? String(row.restaurant_id) : null,
    pureVegOnly: Boolean(row.pure_veg_only),
    usageLimit: Number(row.usage_limit),
    usedCount: Number(row.used_count),
    isActive: Boolean(row.is_active),
    expiresAt: String(row.expires_at),
  };
}

export function mapSbAddress(row: Record<string, unknown>): Address {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    label: String(row.label),
    recipientName: String(row.recipient_name),
    phone: String(row.phone),
    line1: String(row.line1),
    line2: String(row.line2 || ""),
    landmark: String(row.landmark || ""),
    gateName: String(row.gate_name || ""),
    deliveryNote: String(row.delivery_note || ""),
    pinConfirmed: Boolean(row.pin_confirmed),
    city: String(row.city),
    pincode: String(row.pincode),
    lat: Number(row.lat),
    lng: Number(row.lng),
    isDefault: Boolean(row.is_default),
  };
}

export function mapSbReview(row: Record<string, unknown>): Review {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    userId: String(row.user_id),
    userName: String(row.user_name || "SwiftBite Diner"),
    restaurantId: String(row.restaurant_id),
    foodRating: Number(row.food_rating),
    deliveryRating: Number(row.delivery_rating),
    comment: String(row.comment || ""),
    createdAt: String(row.created_at),
  };
}

export function mapSbWalletTx(row: Record<string, unknown>): WalletTransaction {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    type: row.type as WalletTransaction["type"],
    amountPaise: Number(row.amount_paise),
    description: String(row.description),
    referenceId: row.reference_id ? String(row.reference_id) : null,
    createdAt: String(row.created_at),
  };
}

export function mapSbGroupCart(
  gc: Record<string, unknown>,
  items: GroupCartItem[],
  rest?: Record<string, unknown> | null
): GroupCart {
  return {
    id: String(gc.id),
    code: String(gc.code),
    title: String(gc.title || "Team Group Order"),
    hostUserId: String(gc.host_user_id),
    hostName: String(gc.host_name),
    restaurantId: String(gc.restaurant_id),
    restaurantName: String(rest?.name || "Restaurant"),
    restaurantSlug: String(rest?.slug || gc.restaurant_id),
    status: gc.status as GroupCart["status"],
    splitMode: gc.split_mode as SplitMode,
    isOfficeLunch: Boolean(gc.is_office_lunch),
    perPersonBudgetPaise: Number(gc.per_person_budget_paise || 0),
    orderDeadlineAt: gc.order_deadline_at ? String(gc.order_deadline_at) : null,
    readyParticipants: Array.isArray(gc.ready_participants_json)
      ? (gc.ready_participants_json as ReadyParticipantState[])
      : [],
    invitedMembers: Array.isArray(gc.invited_members_json) ? (gc.invited_members_json as string[]) : [],
    isReusableTemplate: Boolean(gc.is_reusable_template),
    targetHeadcount: Number(gc.target_headcount || 4),
    parentGroupId: gc.parent_group_id ? String(gc.parent_group_id) : null,
    items,
    createdAt: String(gc.created_at),
  };
}

export function mapSbOrder(row: Record<string, unknown>): Order {
  const restRaw = row.sb_restaurants;
  const rest = (Array.isArray(restRaw) ? restRaw[0] : restRaw) as
    | Record<string, unknown>
    | null
    | undefined;
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    restaurantId: String(row.restaurant_id),
    restaurantName: rest?.name ? String(rest.name) : undefined,
    restaurantSlug: rest?.slug ? String(rest.slug) : undefined,
    restaurantImage: rest?.cover_image ? String(rest.cover_image) : undefined,
    restaurantArea: rest?.area ? String(rest.area) : undefined,
    restaurantAddress: rest?.address ? String(rest.address) : undefined,
    restaurantLat: rest?.lat !== undefined ? Number(rest.lat) : undefined,
    restaurantLng: rest?.lng !== undefined ? Number(rest.lng) : undefined,
    restaurantPickupInstructions: rest?.pickup_instructions
      ? String(rest.pickup_instructions)
      : undefined,
    groupCartId: row.group_cart_id ? String(row.group_cart_id) : null,
    fulfillmentType: (row.fulfillment_type as FulfillmentType) || "delivery",
    pickupCode: row.pickup_code ? String(row.pickup_code) : null,
    roadDistanceKm:
      row.road_distance_km !== null && row.road_distance_km !== undefined
        ? Number(row.road_distance_km)
        : null,
    roadDurationMins:
      row.road_duration_mins !== null && row.road_duration_mins !== undefined
        ? Number(row.road_duration_mins)
        : null,
    status: row.status as OrderStatus,
    paymentMethod: row.payment_method as PaymentMethod,
    paymentStatus: row.payment_status as PaymentStatus,
    razorpayOrderId: row.razorpay_order_id ? String(row.razorpay_order_id) : null,
    razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
    subtotalPaise: Number(row.subtotal_paise),
    discountPaise: Number(row.discount_paise),
    deliveryFeePaise: Number(row.delivery_fee_paise),
    platformFeePaise: Number(row.platform_fee_paise),
    gstPaise: Number(row.gst_paise),
    tipPaise: Number(row.tip_paise),
    walletUsedPaise: Number(row.wallet_used_paise),
    totalPaise: Number(row.total_paise),
    promoCode: row.promo_code ? String(row.promo_code) : null,
    deliveryAddress: (row.delivery_address_json as Order["deliveryAddress"]) || {
      line1: "",
      city: "Bengaluru",
      pincode: "560038",
    },
    deliveryInstructions: String(row.delivery_instructions || ""),
    scheduledFor: row.scheduled_for ? String(row.scheduled_for) : null,
    deliveryOtp: String(row.delivery_otp),
    riderUserId: row.rider_user_id ? String(row.rider_user_id) : null,
    riderName: row.rider_name ? String(row.rider_name) : null,
    riderPhone: row.rider_phone ? String(row.rider_phone) : null,
    riderVehicle: row.rider_vehicle ? String(row.rider_vehicle) : null,
    riderLat: row.rider_lat !== null && row.rider_lat !== undefined ? Number(row.rider_lat) : null,
    riderLng: row.rider_lng !== null && row.rider_lng !== undefined ? Number(row.rider_lng) : null,
    riderUpdatedAt: row.rider_updated_at ? String(row.rider_updated_at) : null,
    riderDelayReason: row.rider_delay_reason ? String(row.rider_delay_reason) : null,
    needsIntervention: Boolean(row.needs_intervention),
    interventionNote: String(row.intervention_note || ""),
    estimatedDeliveryAt: row.estimated_delivery_at ? String(row.estimated_delivery_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export async function getFullSupabaseOrder(
  supabase: SupabaseClient,
  orderId: string
): Promise<Order | null> {
  const { data: row } = await supabase
    .from("sb_orders")
    .select("*, sb_restaurants(name, slug, cover_image, area, address, lat, lng, pickup_instructions)")
    .or(`id.eq.${orderId},order_number.eq.${orderId}`)
    .maybeSingle();

  if (!row) return null;
  const order = mapSbOrder(row as Record<string, unknown>);

  const [{ data: items }, { data: events }, { data: messages }, { data: rev }] = await Promise.all([
    supabase.from("sb_order_items").select("*").eq("order_id", order.id),
    supabase
      .from("sb_order_events")
      .select("*")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("sb_order_messages")
      .select("*")
      .eq("order_id", order.id)
      .order("created_at", { ascending: true }),
    supabase.from("sb_reviews").select("id").eq("order_id", order.id).maybeSingle(),
  ]);

  order.items = (items || []).map(
    (ir): OrderItem => ({
      id: String(ir.id),
      orderId: String(ir.order_id),
      menuItemId: String(ir.menu_item_id),
      itemName: String(ir.item_name),
      dietaryTag: ir.dietary_tag as DietaryTag,
      quantity: Number(ir.quantity),
      unitPricePaise: Number(ir.unit_price_paise),
      selectedModifiers: Array.isArray(ir.selected_modifiers_json)
        ? (ir.selected_modifiers_json as SelectedModifier[])
        : [],
      totalPaise: Number(ir.total_paise),
      notes: String(ir.notes || ""),
    })
  );

  order.events = (events || []).map(
    (er): OrderEvent => ({
      id: String(er.id),
      orderId: String(er.order_id),
      status: String(er.status),
      title: String(er.title),
      description: String(er.description),
      actorRole: String(er.actor_role),
      createdAt: String(er.created_at),
    })
  );

  order.messages = (messages || []).map(
    (mr): OrderMessage => ({
      id: String(mr.id),
      orderId: String(mr.order_id),
      senderRole: mr.sender_role as OrderMessage["senderRole"],
      senderName: String(mr.sender_name),
      message: String(mr.message),
      createdAt: String(mr.created_at),
    })
  );

  order.hasReview = Boolean(rev);
  return order;
}
