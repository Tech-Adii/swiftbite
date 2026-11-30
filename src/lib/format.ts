import type { OrderStatus } from "./types";

export function formatINR(paise: number): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const isNegative = safe < 0;
  const abs = Math.abs(safe);
  const rupees = abs / 100;
  const hasDecimals = abs % 100 !== 0;

  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  }).format(rupees);

  return `${isNegative ? "-" : ""}₹${formatted}`;
}

export function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const ORDER_STATUS_STEPS: Array<{
  status: OrderStatus;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    status: "placed",
    label: "Order Placed",
    shortLabel: "Placed",
    description: "Waiting for restaurant confirmation",
  },
  {
    status: "accepted",
    label: "Confirmed by Kitchen",
    shortLabel: "Confirmed",
    description: "Restaurant has accepted your order",
  },
  {
    status: "preparing",
    label: "Preparing Your Food",
    shortLabel: "Preparing",
    description: "Chefs are freshly cooking your dishes",
  },
  {
    status: "ready_for_pickup",
    label: "Packed & Ready",
    shortLabel: "Ready",
    description: "Sealed safely and awaiting delivery partner",
  },
  {
    status: "out_for_delivery",
    label: "Out for Delivery",
    shortLabel: "On the Way",
    description: "Rider is heading to your doorstep",
  },
  {
    status: "delivered",
    label: "Delivered",
    shortLabel: "Delivered",
    description: "Order delivered successfully — enjoy your meal!",
  },
];

export function getStatusMeta(status: OrderStatus): {
  label: string;
  badgeClass: string;
  stepIndex: number;
} {
  const idx = ORDER_STATUS_STEPS.findIndex((s) => s.status === status);
  switch (status) {
    case "pending_payment":
      return {
        label: "Awaiting Payment",
        badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
        stepIndex: -1,
      };
    case "placed":
      return {
        label: "Order Placed",
        badgeClass: "bg-orange-50 text-orange-700 border-orange-200",
        stepIndex: 0,
      };
    case "accepted":
      return {
        label: "Confirmed",
        badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
        stepIndex: 1,
      };
    case "preparing":
      return {
        label: "Preparing",
        badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
        stepIndex: 2,
      };
    case "ready_for_pickup":
      return {
        label: "Ready for Pickup",
        badgeClass: "bg-teal-50 text-teal-700 border-teal-200",
        stepIndex: 3,
      };
    case "out_for_delivery":
      return {
        label: "Out for Delivery",
        badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
        stepIndex: 4,
      };
    case "delivered":
      return {
        label: "Delivered",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
        stepIndex: 5,
      };
    case "cancelled":
      return {
        label: "Cancelled",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        stepIndex: -1,
      };
    case "rejected":
      return {
        label: "Rejected by Kitchen",
        badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
        stepIndex: -1,
      };
    default:
      return {
        label: status,
        badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        stepIndex: idx,
      };
  }
}
