export type UserRole = "customer" | "restaurant_owner" | "admin";

export type DietaryTag = "veg" | "non_veg" | "vegan" | "egg";

export type RestaurantStatus = "pending" | "approved" | "suspended";

export type FulfillmentType = "delivery" | "pickup";

export type AppLocale = "en" | "kn";

export type OrderStatus =
  | "pending_payment"
  | "placed"
  | "accepted"
  | "preparing"
  | "ready_for_pickup"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "rejected";

export type PaymentMethod = "razorpay" | "wallet" | "cod";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type SplitMode = "host_pays" | "equal_split" | "itemized";

export interface NotificationPrefs {
  kitchenAccepted: boolean;
  etaChanged: boolean;
  riderArrived: boolean;
}

export interface ModifierOption {
  id: string;
  name: string;
  pricePaise: number;
  dietaryTag?: DietaryTag;
}

export interface ModifierGroup {
  id: string;
  title: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  options: ModifierOption[];
}

export interface SelectedModifier {
  groupId: string;
  groupTitle: string;
  optionId: string;
  optionName: string;
  pricePaise: number;
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  walletBalancePaise: number;
  loyaltyPoints: number;
  notificationPrefs?: NotificationPrefs;
  createdAt: string;
}

export interface Address {
  id: string;
  userId: string;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  gateName?: string;
  deliveryNote?: string;
  pinConfirmed?: boolean;
  city: string;
  pincode: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface Restaurant {
  id: string;
  ownerId: string;
  slug: string;
  name: string;
  description: string;
  cuisines: string[];
  coverImage: string;
  area: string;
  city: string;
  address: string;
  lat: number;
  lng: number;
  rating: number;
  reviewCount: number;
  avgDeliveryMins: number;
  deliveryFeePaise: number;
  minOrderPaise: number;
  costForTwoPaise: number;
  isPureVeg: boolean;
  isOpen: boolean;
  status: RestaurantStatus;
  commissionBps: number;
  offerBanner?: string;
  deliveryRadiusKm: number;
  supportsPickup: boolean;
  pickupInstructions: string;
  openingHoursText: string;
  nextOpenAt: string;
  busyExtraMins: number;
  scheduledSlotsEnabled: boolean;
}

export interface MenuCategory {
  id: string;
  restaurantId: string;
  name: string;
  sortOrder: number;
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  name: string;
  description: string;
  pricePaise: number;
  imageUrl: string;
  dietaryTag: DietaryTag;
  spiceLevel: number;
  isBestseller: boolean;
  isAvailable: boolean;
  prepMins: number;
  calories: number;
  modifierGroups: ModifierGroup[];
  portionSize?: string;
  ingredients?: string;
  allergens?: string[];
}

export interface PromoCode {
  id: string;
  code: string;
  title: string;
  description: string;
  discountType: "percent" | "flat";
  discountValue: number;
  maxDiscountPaise: number;
  minOrderPaise: number;
  restaurantId: string | null;
  pureVegOnly?: boolean;
  usageLimit: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: string;
}

export interface CartItem {
  cartItemId: string;
  menuItemId: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  name: string;
  imageUrl: string;
  dietaryTag: DietaryTag;
  basePricePaise: number;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  unitPricePaise: number;
  notes?: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  menuItemId: string;
  itemName: string;
  dietaryTag: DietaryTag;
  quantity: number;
  unitPricePaise: number;
  selectedModifiers: SelectedModifier[];
  totalPaise: number;
  notes: string;
}

export interface OrderEvent {
  id: string;
  orderId: string;
  status: string;
  title: string;
  description: string;
  actorRole: string;
  createdAt: string;
}

export interface OrderMessage {
  id: string;
  orderId: string;
  senderRole: "customer" | "rider" | "restaurant" | "system";
  senderName: string;
  message: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  restaurantId: string;
  restaurantName?: string;
  restaurantSlug?: string;
  restaurantImage?: string;
  restaurantArea?: string;
  restaurantAddress?: string;
  restaurantLat?: number;
  restaurantLng?: number;
  restaurantPickupInstructions?: string;
  groupCartId: string | null;
  fulfillmentType: FulfillmentType;
  pickupCode: string | null;
  roadDistanceKm: number | null;
  roadDurationMins: number | null;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  subtotalPaise: number;
  discountPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  gstPaise: number;
  tipPaise: number;
  walletUsedPaise: number;
  totalPaise: number;
  promoCode: string | null;
  deliveryAddress: Partial<Address> & { line1: string; city: string; pincode: string };
  deliveryInstructions: string;
  scheduledFor: string | null;
  deliveryOtp: string;
  riderUserId?: string | null;
  riderName: string | null;
  riderPhone: string | null;
  riderVehicle: string | null;
  riderLat: number | null;
  riderLng: number | null;
  riderUpdatedAt: string | null;
  riderDelayReason: string | null;
  needsIntervention: boolean;
  interventionNote: string;
  estimatedDeliveryAt: string | null;
  createdAt: string;
  updatedAt: string;
  items?: OrderItem[];
  events?: OrderEvent[];
  messages?: OrderMessage[];
  hasReview?: boolean;
}

export interface Review {
  id: string;
  orderId: string;
  userId: string;
  userName: string;
  restaurantId: string;
  foodRating: number;
  deliveryRating: number;
  comment: string;
  createdAt: string;
}

export interface WalletTransaction {
  id: string;
  userId: string;
  type: "credit" | "debit" | "cashback" | "refund";
  amountPaise: number;
  description: string;
  referenceId: string | null;
  createdAt: string;
}

export interface ReadyParticipantState {
  participantName: string;
  participantId?: string;
  ready: boolean;
  updatedAt: string;
}

export interface GroupCartItem {
  id: string;
  groupCartId: string;
  participantName: string;
  participantId: string;
  menuItemId: string;
  itemName: string;
  dietaryTag: DietaryTag;
  imageUrl: string;
  quantity: number;
  selectedModifiers: SelectedModifier[];
  unitPricePaise: number;
  notes: string;
  createdAt: string;
}

export interface GroupCart {
  id: string;
  code: string;
  title: string;
  hostUserId: string;
  hostName: string;
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  status: "open" | "locked" | "checked_out";
  splitMode: SplitMode;
  isOfficeLunch: boolean;
  perPersonBudgetPaise: number;
  orderDeadlineAt: string | null;
  readyParticipants: ReadyParticipantState[];
  invitedMembers: string[];
  isReusableTemplate: boolean;
  targetHeadcount: number;
  parentGroupId: string | null;
  items: GroupCartItem[];
  createdAt: string;
}

export interface OrderNotification {
  id: string;
  userId: string;
  orderId: string;
  notifType: "kitchen_accepted" | "eta_changed" | "rider_arrived";
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

export interface DeliveryZoneResult {
  restaurantId: string;
  restaurantName: string;
  restaurantSlug: string;
  area: string;
  deliverable: boolean;
  distanceKm: number;
  estRoadKm: number;
  estTravelMins: number;
  deliveryRadiusKm: number;
  supportsPickup: boolean;
  isOpen: boolean;
  nextOpenAt: string;
}
