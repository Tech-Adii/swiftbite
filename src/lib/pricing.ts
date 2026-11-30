import type { FulfillmentType, PromoCode, Restaurant, SelectedModifier } from "./types";

export const PLATFORM_FEE_PAISE = 900; // ₹9
export const FREE_DELIVERY_THRESHOLD_PAISE = 49900; // ₹499
export const GST_RATE = 0.05; // 5% restaurant GST

export interface QuoteLineInput {
  unitPricePaise: number;
  quantity: number;
}

export interface PromoValidationResult {
  valid: boolean;
  discountPaise: number;
  freeDelivery: boolean;
  reason?: string;
}

export interface OrderQuote {
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  gstPaise: number;
  tipPaise: number;
  grossTotalPaise: number;
  walletUsedPaise: number;
  payablePaise: number;
  freeDeliveryApplied: boolean;
  earnedLoyaltyPoints: number;
}

export function calculateUnitPricePaise(
  basePricePaise: number,
  selectedModifiers: SelectedModifier[]
): number {
  const modExtra = selectedModifiers.reduce(
    (sum, mod) => sum + Math.max(0, Math.round(mod.pricePaise || 0)),
    0
  );
  return Math.max(0, Math.round(basePricePaise) + modExtra);
}

/**
 * Computes estimated single-dish all-in cost (item + delivery + platform fee + 5% GST)
 * for accurate "Meals under ₹250 (fees incl.)" budget discovery.
 */
export function estimateAllInDishTotalPaise(
  dishPricePaise: number,
  restaurantDeliveryFeePaise: number,
  fulfillmentType: FulfillmentType = "delivery"
): number {
  const sub = Math.max(0, Math.round(dishPricePaise));
  if (sub === 0) return 0;
  const delFee =
    fulfillmentType === "pickup" || sub >= FREE_DELIVERY_THRESHOLD_PAISE
      ? 0
      : Math.max(0, Math.round(restaurantDeliveryFeePaise));
  const gst = Math.round(sub * GST_RATE);
  return sub + delFee + PLATFORM_FEE_PAISE + gst;
}

/**
 * Computes estimated all-in dinner-for-two total including restaurant fees and 5% GST.
 */
export function estimateDinnerForTwoAllInPaise(
  costForTwoPaise: number,
  restaurantDeliveryFeePaise: number
): number {
  const sub = Math.max(0, Math.round(costForTwoPaise));
  if (sub === 0) return 0;
  const delFee = sub >= FREE_DELIVERY_THRESHOLD_PAISE ? 0 : Math.max(0, Math.round(restaurantDeliveryFeePaise));
  const gst = Math.round(sub * GST_RATE);
  return sub + delFee + PLATFORM_FEE_PAISE + gst;
}

export function validatePromoForQuote(
  promo: PromoCode | null | undefined,
  subtotalPaise: number,
  restaurant: Pick<Restaurant, "id" | "isPureVeg">,
  now = new Date()
): PromoValidationResult {
  if (!promo) {
    return { valid: false, discountPaise: 0, freeDelivery: false, reason: "Promo code not found." };
  }
  if (!promo.isActive) {
    return { valid: false, discountPaise: 0, freeDelivery: false, reason: "This promo code is currently inactive." };
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < now.getTime()) {
    return { valid: false, discountPaise: 0, freeDelivery: false, reason: "This promo code has expired." };
  }
  if (promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
    return { valid: false, discountPaise: 0, freeDelivery: false, reason: "Promo redemption limit reached." };
  }
  if (promo.restaurantId && promo.restaurantId !== restaurant.id) {
    return {
      valid: false,
      discountPaise: 0,
      freeDelivery: false,
      reason: "This promo is valid only on a participating restaurant.",
    };
  }
  if (promo.pureVegOnly && !restaurant.isPureVeg) {
    return {
      valid: false,
      discountPaise: 0,
      freeDelivery: false,
      reason: "This promo applies exclusively to Pure Veg restaurants.",
    };
  }
  if (subtotalPaise < promo.minOrderPaise) {
    const minRupees = Math.ceil(promo.minOrderPaise / 100);
    return {
      valid: false,
      discountPaise: 0,
      freeDelivery: false,
      reason: `Add items worth at least ₹${minRupees} to apply ${promo.code}.`,
    };
  }

  if (promo.code.toUpperCase() === "FREEDEL") {
    return { valid: true, discountPaise: 0, freeDelivery: true };
  }

  let discountPaise = 0;
  if (promo.discountType === "percent") {
    discountPaise = Math.round((subtotalPaise * promo.discountValue) / 100);
    if (promo.maxDiscountPaise > 0) {
      discountPaise = Math.min(discountPaise, promo.maxDiscountPaise);
    }
  } else {
    discountPaise = promo.discountValue;
  }

  discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise));
  return { valid: true, discountPaise, freeDelivery: false };
}

export function computeOrderQuote(params: {
  items: QuoteLineInput[];
  restaurant: Pick<Restaurant, "id" | "deliveryFeePaise" | "isPureVeg">;
  promo?: PromoCode | null;
  tipPaise?: number;
  useWallet?: boolean;
  walletBalancePaise?: number;
  fulfillmentType?: FulfillmentType;
}): OrderQuote {
  const fulfillment = params.fulfillmentType || "delivery";
  const subtotalPaise = params.items.reduce(
    (sum, item) => sum + Math.round(item.unitPricePaise) * Math.max(1, Math.round(item.quantity)),
    0
  );

  const promoResult = params.promo
    ? validatePromoForQuote(params.promo, subtotalPaise, params.restaurant)
    : { valid: false, discountPaise: 0, freeDelivery: false };

  const discountPaise = promoResult.valid ? promoResult.discountPaise : 0;
  const freeDeliveryApplied =
    fulfillment === "pickup" ||
    subtotalPaise >= FREE_DELIVERY_THRESHOLD_PAISE ||
    (promoResult.valid && promoResult.freeDelivery);

  const deliveryFeePaise =
    subtotalPaise === 0 || freeDeliveryApplied ? 0 : Math.max(0, Math.round(params.restaurant.deliveryFeePaise));
  const platformFeePaise = subtotalPaise === 0 ? 0 : PLATFORM_FEE_PAISE;
  const taxableFoodPaise = Math.max(0, subtotalPaise - discountPaise);
  const gstPaise = Math.round(taxableFoodPaise * GST_RATE);
  const tipPaise = fulfillment === "pickup" ? 0 : Math.max(0, Math.round(params.tipPaise || 0));

  const grossTotalPaise = Math.max(
    0,
    taxableFoodPaise + deliveryFeePaise + platformFeePaise + gstPaise + tipPaise
  );

  const availableWallet = Math.max(0, Math.round(params.walletBalancePaise || 0));
  const walletUsedPaise = params.useWallet ? Math.min(availableWallet, grossTotalPaise) : 0;
  const payablePaise = Math.max(0, grossTotalPaise - walletUsedPaise);
  const earnedLoyaltyPoints = Math.floor(taxableFoodPaise / 10000); // 1 pt per ₹100

  return {
    subtotalPaise,
    discountPaise,
    deliveryFeePaise,
    platformFeePaise,
    gstPaise,
    tipPaise,
    grossTotalPaise,
    walletUsedPaise,
    payablePaise,
    freeDeliveryApplied,
    earnedLoyaltyPoints,
  };
}
