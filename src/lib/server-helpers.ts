import crypto from "node:crypto";
import { getSessionFromCookies, mapUserRow } from "./auth";
import type { SqliteDb } from "./db";
import { runInTransaction } from "./db";
import type {
  Address,
  DietaryTag,
  GroupCart,
  GroupCartItem,
  MenuCategory,
  MenuItem,
  ModifierGroup,
  Order,
  OrderEvent,
  OrderItem,
  OrderMessage,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PromoCode,
  Restaurant,
  RestaurantStatus,
  Review,
  SelectedModifier,
  SplitMode,
  UserRole,
  UserSummary,
  WalletTransaction,
} from "./types";

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== "string" || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function getAuthenticatedUser(db: SqliteDb): Promise<UserSummary | null> {
  const session = await getSessionFromCookies();
  if (!session) return null;
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(session.userId);
  return row ? mapUserRow(row) : null;
}

export function hasRole(user: UserSummary | null, roles: UserRole[]): user is UserSummary {
  return Boolean(user && roles.includes(user.role));
}

export function mapAddressRow(row: Record<string, unknown>): Address {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    label: String(row.label),
    recipientName: String(row.recipient_name),
    phone: String(row.phone),
    line1: String(row.line1),
    line2: String(row.line2 || ""),
    landmark: String(row.landmark || ""),
    city: String(row.city),
    pincode: String(row.pincode),
    lat: Number(row.lat),
    lng: Number(row.lng),
    isDefault: Boolean(Number(row.is_default)),
  };
}

export function mapRestaurantRow(row: Record<string, unknown>): Restaurant {
  return {
    id: String(row.id),
    ownerId: String(row.owner_id),
    slug: String(row.slug),
    name: String(row.name),
    description: String(row.description),
    cuisines: safeJsonParse<string[]>(row.cuisines_json, []),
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
    isPureVeg: Boolean(Number(row.is_pure_veg)),
    isOpen: Boolean(Number(row.is_open)),
    status: row.status as RestaurantStatus,
    commissionBps: Number(row.commission_bps),
    offerBanner: String(row.offer_banner || ""),
    deliveryRadiusKm: row.delivery_radius_km !== undefined ? Number(row.delivery_radius_km) : 6.0,
    supportsPickup: row.supports_pickup !== undefined ? Boolean(row.supports_pickup) : true,
    pickupInstructions: String(row.pickup_instructions || "Collect at main counter with your pickup code."),
    openingHoursText: String(row.opening_hours_text || "10:30 AM - 11:30 PM"),
    nextOpenAt: String(row.next_open_at || ""),
    busyExtraMins: Number(row.busy_extra_mins || 0),
    scheduledSlotsEnabled:
      row.scheduled_slots_enabled !== undefined ? Boolean(row.scheduled_slots_enabled) : true,
  };
}

export function mapMenuCategoryRow(row: Record<string, unknown>): MenuCategory {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    name: String(row.name),
    sortOrder: Number(row.sort_order),
  };
}

export function mapMenuItemRow(row: Record<string, unknown>): MenuItem {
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
    isBestseller: Boolean(Number(row.is_bestseller)),
    isAvailable: Boolean(Number(row.is_available)),
    prepMins: Number(row.prep_mins),
    calories: Number(row.calories),
    modifierGroups: safeJsonParse<ModifierGroup[]>(row.modifier_groups_json, []),
  };
}

export function mapPromoRow(row: Record<string, unknown>): PromoCode {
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
    pureVegOnly: Boolean(Number(row.pure_veg_only)),
    usageLimit: Number(row.usage_limit),
    usedCount: Number(row.used_count),
    isActive: Boolean(Number(row.is_active)),
    expiresAt: String(row.expires_at),
  };
}

export function mapOrderRow(row: Record<string, unknown>): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    restaurantId: String(row.restaurant_id),
    restaurantName: row.restaurant_name ? String(row.restaurant_name) : undefined,
    restaurantSlug: row.restaurant_slug ? String(row.restaurant_slug) : undefined,
    restaurantImage: row.restaurant_image ? String(row.restaurant_image) : undefined,
    restaurantArea: row.restaurant_area ? String(row.restaurant_area) : undefined,
    restaurantLat: row.restaurant_lat !== undefined ? Number(row.restaurant_lat) : undefined,
    restaurantLng: row.restaurant_lng !== undefined ? Number(row.restaurant_lng) : undefined,
    groupCartId: row.group_cart_id ? String(row.group_cart_id) : null,
    fulfillmentType: "delivery",
    pickupCode: null,
    roadDistanceKm: null,
    roadDurationMins: null,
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
    deliveryAddress: safeJsonParse(row.delivery_address_json, {
      line1: "",
      city: "Bengaluru",
      pincode: "560038",
    }),
    deliveryInstructions: String(row.delivery_instructions || ""),
    scheduledFor: row.scheduled_for ? String(row.scheduled_for) : null,
    deliveryOtp: String(row.delivery_otp),
    riderName: row.rider_name ? String(row.rider_name) : null,
    riderPhone: row.rider_phone ? String(row.rider_phone) : null,
    riderVehicle: row.rider_vehicle ? String(row.rider_vehicle) : null,
    riderLat: row.rider_lat !== null && row.rider_lat !== undefined ? Number(row.rider_lat) : null,
    riderLng: row.rider_lng !== null && row.rider_lng !== undefined ? Number(row.rider_lng) : null,
    riderUpdatedAt: null,
    riderDelayReason: null,
    needsIntervention: false,
    interventionNote: "",
    estimatedDeliveryAt: row.estimated_delivery_at ? String(row.estimated_delivery_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getFullOrder(db: SqliteDb, orderId: string): Order | null {
  const row = db
    .prepare(
      `SELECT o.*, r.name AS restaurant_name, r.slug AS restaurant_slug, r.cover_image AS restaurant_image,
              r.area AS restaurant_area, r.lat AS restaurant_lat, r.lng AS restaurant_lng
       FROM orders o
       JOIN restaurants r ON r.id = o.restaurant_id
       WHERE o.id = ? OR o.order_number = ?`
    )
    .get(orderId, orderId);

  if (!row) return null;
  const order = mapOrderRow(row);

  const itemRows = db.prepare("SELECT * FROM order_items WHERE order_id = ?").all(order.id);
  order.items = itemRows.map(
    (ir): OrderItem => ({
      id: String(ir.id),
      orderId: String(ir.order_id),
      menuItemId: String(ir.menu_item_id),
      itemName: String(ir.item_name),
      dietaryTag: ir.dietary_tag as DietaryTag,
      quantity: Number(ir.quantity),
      unitPricePaise: Number(ir.unit_price_paise),
      selectedModifiers: safeJsonParse<SelectedModifier[]>(ir.selected_modifiers_json, []),
      totalPaise: Number(ir.total_paise),
      notes: String(ir.notes || ""),
    })
  );

  const eventRows = db
    .prepare("SELECT * FROM order_events WHERE order_id = ? ORDER BY created_at ASC")
    .all(order.id);
  order.events = eventRows.map(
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

  const msgRows = db
    .prepare("SELECT * FROM order_messages WHERE order_id = ? ORDER BY created_at ASC")
    .all(order.id);
  order.messages = msgRows.map(
    (mr): OrderMessage => ({
      id: String(mr.id),
      orderId: String(mr.order_id),
      senderRole: mr.sender_role as OrderMessage["senderRole"],
      senderName: String(mr.sender_name),
      message: String(mr.message),
      createdAt: String(mr.created_at),
    })
  );

  const reviewRow = db.prepare("SELECT id FROM reviews WHERE order_id = ?").get(order.id);
  order.hasReview = Boolean(reviewRow);

  return order;
}

export function getFullGroupCart(db: SqliteDb, code: string): GroupCart | null {
  const row = db
    .prepare(
      `SELECT g.*, u.name AS host_name, r.name AS restaurant_name, r.slug AS restaurant_slug
       FROM group_carts g
       JOIN users u ON u.id = g.host_user_id
       JOIN restaurants r ON r.id = g.restaurant_id
       WHERE UPPER(g.code) = UPPER(?)`
    )
    .get(code);
  if (!row) return null;

  const itemRows = db
    .prepare(
      `SELECT gci.*, mi.name AS item_name, mi.dietary_tag, mi.image_url
       FROM group_cart_items gci
       JOIN menu_items mi ON mi.id = gci.menu_item_id
       WHERE gci.group_cart_id = ?
       ORDER BY gci.created_at ASC`
    )
    .all(String(row.id));

  const items: GroupCartItem[] = itemRows.map((ir) => ({
    id: String(ir.id),
    groupCartId: String(ir.group_cart_id),
    participantName: String(ir.participant_name),
    participantId: String(ir.participant_id),
    menuItemId: String(ir.menu_item_id),
    itemName: String(ir.item_name),
    dietaryTag: ir.dietary_tag as DietaryTag,
    imageUrl: String(ir.image_url),
    quantity: Number(ir.quantity),
    selectedModifiers: safeJsonParse<SelectedModifier[]>(ir.selected_modifiers_json, []),
    unitPricePaise: Number(ir.unit_price_paise),
    notes: String(ir.notes || ""),
    createdAt: String(ir.created_at),
  }));

  return {
    id: String(row.id),
    code: String(row.code),
    title: "Team Group Order",
    hostUserId: String(row.host_user_id),
    hostName: String(row.host_name),
    restaurantId: String(row.restaurant_id),
    restaurantName: String(row.restaurant_name),
    restaurantSlug: String(row.restaurant_slug),
    status: row.status as GroupCart["status"],
    splitMode: row.split_mode as SplitMode,
    isOfficeLunch: false,
    perPersonBudgetPaise: 0,
    orderDeadlineAt: null,
    readyParticipants: [],
    invitedMembers: [],
    isReusableTemplate: false,
    targetHeadcount: 4,
    parentGroupId: null,
    items,
    createdAt: String(row.created_at),
  };
}

export function mapReviewRow(row: Record<string, unknown>): Review {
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

export function mapWalletTxRow(row: Record<string, unknown>): WalletTransaction {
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

export const PARTNER_STATUS_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: [],
  placed: ["accepted", "rejected"],
  accepted: ["preparing", "rejected"],
  preparing: ["ready_for_pickup"],
  ready_for_pickup: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
  rejected: [],
};

const DEMO_RIDERS = [
  { name: "Karthik Gowda", phone: "+91 97410 88221", vehicle: "Ather 450X • KA-03-EV-8842" },
  { name: "Manjunath R.", phone: "+91 97410 33194", vehicle: "Ola S1 Pro • KA-01-EV-5410" },
  { name: "Deepak Shetty", phone: "+91 97410 77605", vehicle: "TVS iQube • KA-05-EV-9023" },
];

export function transitionOrderStatus(
  db: SqliteDb,
  params: {
    orderId: string;
    nextStatus: OrderStatus;
    actorRole: UserRole | "system";
    title?: string;
    description?: string;
    otpInput?: string;
  }
): { ok: true; order: Order } | { ok: false; error: string; statusCode: number } {
  const existing = getFullOrder(db, params.orderId);
  if (!existing) {
    return { ok: false, error: "Order not found.", statusCode: 404 };
  }

  if (params.nextStatus === "delivered" && params.otpInput !== undefined) {
    if (params.otpInput.trim() !== existing.deliveryOtp) {
      return { ok: false, error: "Invalid 4-digit delivery OTP.", statusCode: 400 };
    }
  }

  const nowIso = new Date().toISOString();

  const updated = runInTransaction(db, () => {
    let riderName = existing.riderName;
    let riderPhone = existing.riderPhone;
    let riderVehicle = existing.riderVehicle;
    let riderLat = existing.riderLat;
    let riderLng = existing.riderLng;

    const restLat = existing.restaurantLat ?? 12.9718;
    const restLng = existing.restaurantLng ?? 77.6412;
    const custLat = existing.deliveryAddress.lat ?? 12.9784;
    const custLng = existing.deliveryAddress.lng ?? 77.6408;

    if (params.nextStatus === "accepted" && !riderName) {
      const picked = DEMO_RIDERS[Math.floor(Math.random() * DEMO_RIDERS.length)];
      riderName = picked.name;
      riderPhone = picked.phone;
      riderVehicle = picked.vehicle;
      riderLat = restLat;
      riderLng = restLng;
    } else if (params.nextStatus === "ready_for_pickup") {
      riderLat = restLat + (custLat - restLat) * 0.15;
      riderLng = restLng + (custLng - restLng) * 0.15;
    } else if (params.nextStatus === "out_for_delivery") {
      riderLat = restLat + (custLat - restLat) * 0.62;
      riderLng = restLng + (custLng - restLng) * 0.62;
    } else if (params.nextStatus === "delivered") {
      riderLat = custLat;
      riderLng = custLng;
    }

    let nextPaymentStatus = existing.paymentStatus;
    const isRefundableCancel =
      (params.nextStatus === "cancelled" || params.nextStatus === "rejected") &&
      (existing.paymentStatus === "paid" || existing.walletUsedPaise > 0);

    if (isRefundableCancel) {
      const paidOnline = existing.paymentStatus === "paid" ? existing.totalPaise : 0;
      const refundAmount = existing.walletUsedPaise + paidOnline;
      if (refundAmount > 0) {
        db.prepare("UPDATE users SET wallet_balance_paise = wallet_balance_paise + ? WHERE id = ?").run(
          refundAmount,
          existing.userId
        );
        db.prepare(
          `INSERT INTO wallet_transactions (id, user_id, type, amount_paise, description, reference_id, created_at)
           VALUES (?, ?, 'refund', ?, ?, ?, ?)`
        ).run(
          makeId("wtx"),
          existing.userId,
          refundAmount,
          `Instant refund for ${params.nextStatus} order #${existing.orderNumber}`,
          existing.id,
          nowIso
        );
        nextPaymentStatus = "refunded";
      }
    }

    db.prepare(
      `UPDATE orders
       SET status = ?, payment_status = ?, rider_name = ?, rider_phone = ?, rider_vehicle = ?,
           rider_lat = ?, rider_lng = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      params.nextStatus,
      nextPaymentStatus,
      riderName,
      riderPhone,
      riderVehicle,
      riderLat,
      riderLng,
      nowIso,
      existing.id
    );

    const statusTitles: Record<OrderStatus, { title: string; desc: string }> = {
      pending_payment: { title: "Awaiting Payment", desc: "Order waiting for payment completion." },
      placed: { title: "Order Placed", desc: "Sent to restaurant kitchen queue." },
      accepted: { title: "Confirmed by Kitchen", desc: `${existing.restaurantName || "Restaurant"} accepted your order.` },
      preparing: { title: "Preparing Your Food", desc: "Chefs are freshly cooking your dishes." },
      ready_for_pickup: { title: "Packed & Ready", desc: "Sealed and handed to rider for dispatch." },
      out_for_delivery: { title: "Out for Delivery", desc: `${riderName || "Rider"} is on the way to your doorstep.` },
      delivered: { title: "Delivered", desc: "Order completed with OTP verification." },
      cancelled: { title: "Order Cancelled", desc: "Order cancelled and eligible funds refunded to SwiftWallet." },
      rejected: { title: "Order Rejected", desc: "Restaurant could not fulfill this order; instant refund issued." },
    };

    const meta = statusTitles[params.nextStatus];
    db.prepare(
      `INSERT INTO order_events (id, order_id, status, title, description, actor_role, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(
      makeId("ev"),
      existing.id,
      params.nextStatus,
      params.title || meta.title,
      params.description || meta.desc,
      params.actorRole,
      nowIso
    );

    if (params.nextStatus === "out_for_delivery") {
      db.prepare(
        `INSERT INTO order_messages (id, order_id, sender_role, sender_name, message, created_at)
         VALUES (?, ?, 'rider', ?, ?, ?)`
      ).run(
        makeId("msg"),
        existing.id,
        riderName || "Delivery Partner",
        `Picked up your order from ${existing.restaurantName || "the kitchen"}! Reaching you shortly — please keep OTP ${existing.deliveryOtp} handy.`,
        nowIso
      );
    }

    return getFullOrder(db, existing.id)!;
  });

  return { ok: true, order: updated };
}
