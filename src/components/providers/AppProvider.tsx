"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DoorstepMapModal } from "@/components/maps/DoorstepMapModal";
import { BENGALURU_CENTER } from "@/lib/geo";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  Address,
  AppLocale,
  CartItem,
  DeliveryZoneResult,
  DietaryTag,
  OrderNotification,
  Restaurant,
  SelectedModifier,
  UserSummary,
} from "@/lib/types";

export interface RazorpayInfo {
  configured: boolean;
  keyId: string;
  source?: "razorpay-keys.json" | "env" | "unconfigured";
}

export interface ConfirmedPin {
  lat: number;
  lng: number;
  line1: string;
  area: string;
  pincode: string;
  gateName: string;
  landmark: string;
  confirmed: boolean;
}

interface ToastItem {
  id: string;
  message: string;
  tone: "success" | "error" | "info";
}

interface PendingConflict {
  currentRestaurantName: string;
  newItem: CartItem;
}

interface AddToCartInput {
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

export type ThemeMode = "light" | "dark";

interface AppContextValue {
  user: UserSummary | null;
  authLoading: boolean;
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
  locale: AppLocale;
  setLocale: (next: AppLocale) => void;
  toggleLocale: () => void;
  confirmedPin: ConfirmedPin;
  setConfirmedPin: (pin: ConfirmedPin) => void;
  deliveryZones: Record<string, DeliveryZoneResult>;
  checkDoorDelivery: (lat: number, lng: number) => Promise<void>;
  isDoorMapOpen: boolean;
  setIsDoorMapOpen: (open: boolean) => void;
  addresses: Address[];
  selectedAddress: Address | null;
  setSelectedAddressId: (id: string) => void;
  favoriteIds: string[];
  notifications: OrderNotification[];
  unreadNotifCount: number;
  markNotificationsRead: () => Promise<void>;
  razorpayInfo: RazorpayInfo;
  cart: CartItem[];
  cartCount: number;
  cartSubtotalPaise: number;
  cartRestaurantId: string | null;
  cartRestaurantName: string | null;
  cartRestaurantSlug: string | null;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAuthModalOpen: boolean;
  setIsAuthModalOpen: (open: boolean) => void;
  isCommandOpen: boolean;
  setIsCommandOpen: (open: boolean) => void;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  toggleFavorite: (restaurantId: string) => Promise<void>;
  addToCart: (input: AddToCartInput) => void;
  updateCartQuantity: (cartItemId: string, delta: number) => void;
  clearCart: () => void;
  replaceCartWithItems: (items: CartItem[]) => void;
  showToast: (message: string, tone?: "success" | "error" | "info") => void;
}

const CART_STORAGE_KEY = "swiftbite_cart_v1";
const ADDR_STORAGE_KEY = "swiftbite_selected_addr_v1";
const THEME_STORAGE_KEY = "swiftbite_theme";
const LOCALE_STORAGE_KEY = "swiftbite_locale";
const PIN_STORAGE_KEY = "swiftbite_confirmed_pin_v1";

const DEFAULT_PIN: ConfirmedPin = {
  lat: 12.9784,
  lng: 77.6408,
  line1: "100 Feet Road, Indiranagar",
  area: "Indiranagar",
  pincode: "560038",
  gateName: "",
  landmark: "Near Metro Station",
  confirmed: false,
};

const AppContext = createContext<AppContextValue | null>(null);

function makeCartSignature(menuItemId: string, mods: SelectedModifier[], notes?: string) {
  const modKey = [...mods]
    .sort((a, b) => `${a.groupId}:${a.optionId}`.localeCompare(`${b.groupId}:${b.optionId}`))
    .map((m) => `${m.groupId}:${m.optionId}`)
    .join("|");
  return `${menuItemId}__${modKey}__${(notes || "").trim()}`;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [theme, setThemeState] = useState<ThemeMode>("light");
  const [locale, setLocaleState] = useState<AppLocale>("en");
  const [confirmedPin, setConfirmedPinState] = useState<ConfirmedPin>(DEFAULT_PIN);
  const [deliveryZones, setDeliveryZones] = useState<Record<string, DeliveryZoneResult>>({});
  const [mapRestaurants, setMapRestaurants] = useState<Restaurant[]>([]);
  const [isDoorMapOpen, setIsDoorMapOpen] = useState(false);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressIdState] = useState<string>("");
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);

  const [razorpayInfo, setRazorpayInfo] = useState<RazorpayInfo>({
    configured: false,
    keyId: "",
    source: "unconfigured",
  });
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [conflict, setConflict] = useState<PendingConflict | null>(null);

  const applyThemeClass = useCallback((nextTheme: ThemeMode) => {
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // ignore storage errors
    }
  }, []);

  const setTheme = useCallback(
    (next: ThemeMode) => {
      setThemeState(next);
      applyThemeClass(next);
    },
    [applyThemeClass]
  );

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      applyThemeClass(next);
      return next;
    });
  }, [applyThemeClass]);

  const setLocale = useCallback((next: AppLocale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const toggleLocale = useCallback(() => {
    setLocaleState((prev) => {
      const next: AppLocale = prev === "en" ? "kn" : "en";
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const setConfirmedPin = useCallback((pin: ConfirmedPin) => {
    setConfirmedPinState(pin);
    try {
      window.localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify(pin));
    } catch {
      // ignore
    }
  }, []);

  const checkDoorDelivery = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch("/api/geo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat, lng }),
      });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.results)) {
        const nextMap: Record<string, DeliveryZoneResult> = {};
        for (const item of data.results as DeliveryZoneResult[]) {
          nextMap[item.restaurantId] = item;
        }
        setDeliveryZones(nextMap);
      }
    } catch {
      // ignore network jitter
    }
  }, []);

  const showToast = useCallback((message: string, tone: "success" | "error" | "info" = "info") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) return;
      const d = await res.json();
      if (Array.isArray(d.notifications)) setNotifications(d.notifications);
    } catch {
      // ignore
    }
  }, []);

  const markNotificationsRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ markAllRead: true }),
    }).catch(() => null);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setUser(data.user || null);
      setAddresses(data.addresses || []);
      setFavoriteIds(data.favoriteIds || []);
      if (data.razorpay) {
        setRazorpayInfo({
          configured: Boolean(data.razorpay.configured),
          keyId: data.razorpay.keyId || "",
          source: data.razorpay.source || (data.razorpay.configured ? "razorpay-keys.json" : "unconfigured"),
        });
      }

      const addrs = (data.addresses || []) as Address[];
      if (addrs.length > 0) {
        const storedAddrId =
          typeof window !== "undefined" ? window.localStorage.getItem(ADDR_STORAGE_KEY) : null;
        const found = addrs.find((a) => a.id === storedAddrId) || addrs.find((a) => a.isDefault) || addrs[0];
        setSelectedAddressIdState(found.id);
        if (found.lat && found.lng) {
          setConfirmedPinState((prev) =>
            prev.confirmed
              ? prev
              : {
                  lat: found.lat || BENGALURU_CENTER.lat,
                  lng: found.lng || BENGALURU_CENTER.lng,
                  line1: found.line1,
                  area: found.label || found.city,
                  pincode: found.pincode,
                  gateName: found.gateName || "",
                  landmark: found.landmark || "",
                  confirmed: Boolean(found.pinConfirmed),
                }
          );
        }
      } else {
        setSelectedAddressIdState("");
      }

      if (data.user) {
        void loadNotifications();
      } else {
        setNotifications([]);
      }
    } catch {
      // ignore network jitter
    } finally {
      setAuthLoading(false);
    }
  }, [loadNotifications]);

  useEffect(() => {
    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (savedTheme === "dark" || savedTheme === "light") {
        setThemeState(savedTheme);
        document.documentElement.classList.toggle("dark", savedTheme === "dark");
      } else if (document.documentElement.classList.contains("dark")) {
        setThemeState("dark");
      }

      const savedLocale = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      if (savedLocale === "en" || savedLocale === "kn") {
        setLocaleState(savedLocale);
      }

      const savedPinRaw = window.localStorage.getItem(PIN_STORAGE_KEY);
      if (savedPinRaw) {
        const parsedPin = JSON.parse(savedPinRaw) as ConfirmedPin;
        if (parsedPin && Number.isFinite(parsedPin.lat) && Number.isFinite(parsedPin.lng)) {
          setConfirmedPinState(parsedPin);
          void checkDoorDelivery(parsedPin.lat, parsedPin.lng);
        }
      }
    } catch {
      // ignore
    }

    try {
      const raw = window.localStorage.getItem(CART_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setCart(parsed);
      }
    } catch {
      // ignore invalid storage
    }

    fetch("/api/restaurants", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.restaurants)) setMapRestaurants(d.restaurants);
      })
      .catch(() => null);

    void refreshSession();
  }, [refreshSession, checkDoorDelivery]);

  // Poll notifications cleanly when signed in
  useEffect(() => {
    if (!user) return;
    const t = setInterval(() => void loadNotifications(), 12000);
    return () => clearInterval(t);
  }, [user, loadNotifications]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  const setSelectedAddressId = useCallback(
    (id: string) => {
      setSelectedAddressIdState(id);
      const found = addresses.find((a) => a.id === id);
      if (found) {
        setConfirmedPin({
          lat: found.lat || DEFAULT_PIN.lat,
          lng: found.lng || DEFAULT_PIN.lng,
          line1: found.line1,
          area: found.label || found.city,
          pincode: found.pincode,
          gateName: found.gateName || "",
          landmark: found.landmark || "",
          confirmed: Boolean(found.pinConfirmed),
        });
        if (found.lat && found.lng) {
          void checkDoorDelivery(found.lat, found.lng);
        }
      }
      try {
        window.localStorage.setItem(ADDR_STORAGE_KEY, id);
      } catch {
        // ignore
      }
    },
    [addresses, setConfirmedPin, checkDoorDelivery]
  );

  const logout = useCallback(async () => {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setAddresses([]);
    setFavoriteIds([]);
    setNotifications([]);
    setSelectedAddressIdState("");
    showToast("Signed out of SwiftBite", "info");
  }, [showToast]);

  const toggleFavorite = useCallback(
    async (restaurantId: string) => {
      if (!user) {
        setIsAuthModalOpen(true);
        showToast("Sign in to save favorite restaurants", "info");
        return;
      }
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restaurantId }),
      });
      if (res.ok) {
        const data = await res.json();
        setFavoriteIds(data.favoriteIds || []);
        showToast(data.favorited ? "Added to Favorites" : "Removed from Favorites", "success");
      }
    },
    [user, showToast]
  );

  const addToCart = useCallback(
    (input: AddToCartInput) => {
      const newCartItem: CartItem = {
        ...input,
        cartItemId: makeCartSignature(input.menuItemId, input.selectedModifiers, input.notes),
      };

      setCart((prev) => {
        if (prev.length > 0 && prev[0].restaurantId !== input.restaurantId) {
          setConflict({
            currentRestaurantName: prev[0].restaurantName,
            newItem: newCartItem,
          });
          return prev;
        }
        const existingIdx = prev.findIndex((i) => i.cartItemId === newCartItem.cartItemId);
        if (existingIdx >= 0) {
          const next = [...prev];
          next[existingIdx] = {
            ...next[existingIdx],
            quantity: next[existingIdx].quantity + newCartItem.quantity,
          };
          return next;
        }
        return [...prev, newCartItem];
      });

      if (!(cart.length > 0 && cart[0].restaurantId !== input.restaurantId)) {
        showToast(`Added ${input.name} to cart`, "success");
      }
    },
    [cart, showToast]
  );

  const updateCartQuantity = useCallback((cartItemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.cartItemId === cartItemId ? { ...item, quantity: item.quantity + delta } : item
        )
        .filter((item) => item.quantity > 0)
    );
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const replaceCartWithItems = useCallback((items: CartItem[]) => {
    setCart(items);
  }, []);

  const selectedAddress = useMemo(
    () => addresses.find((a) => a.id === selectedAddressId) || addresses[0] || null,
    [addresses, selectedAddressId]
  );

  const cartCount = useMemo(() => cart.reduce((s, i) => s + i.quantity, 0), [cart]);
  const cartSubtotalPaise = useMemo(
    () => cart.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0),
    [cart]
  );
  const unreadNotifCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const value: AppContextValue = {
    user,
    authLoading,
    theme,
    setTheme,
    toggleTheme,
    locale,
    setLocale,
    toggleLocale,
    confirmedPin,
    setConfirmedPin,
    deliveryZones,
    checkDoorDelivery,
    isDoorMapOpen,
    setIsDoorMapOpen,
    addresses,
    selectedAddress,
    setSelectedAddressId,
    favoriteIds,
    notifications,
    unreadNotifCount,
    markNotificationsRead,
    razorpayInfo,
    cart,
    cartCount,
    cartSubtotalPaise,
    cartRestaurantId: cart[0]?.restaurantId || null,
    cartRestaurantName: cart[0]?.restaurantName || null,
    cartRestaurantSlug: cart[0]?.restaurantSlug || null,
    isCartOpen,
    setIsCartOpen,
    isAuthModalOpen,
    setIsAuthModalOpen,
    isCommandOpen,
    setIsCommandOpen,
    refreshSession,
    logout,
    toggleFavorite,
    addToCart,
    updateCartQuantity,
    clearCart,
    replaceCartWithItems,
    showToast,
  };

  return (
    <AppContext.Provider value={value}>
      {children}

      <DoorstepMapModal restaurants={mapRestaurants} />

      {/* Animated Restaurant Conflict Dialog */}
      <AnimatePresence>
        {conflict ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0, y: 12 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.94, opacity: 0, y: 12 }}
              transition={{ type: "spring", stiffness: 380, damping: 28 }}
              className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">Replace items in cart?</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Your cart currently contains dishes from{" "}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {conflict.currentRestaurantName}
                </span>
                . Discard them and add{" "}
                <span className="font-semibold text-slate-900 dark:text-white">{conflict.newItem.name}</span> from{" "}
                <span className="font-semibold text-slate-900 dark:text-white">
                  {conflict.newItem.restaurantName}
                </span>
                ?
              </p>
              <div className="mt-5 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setConflict(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Keep Current
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCart([conflict.newItem]);
                    showToast(`Started fresh cart with ${conflict.newItem.name}`, "success");
                    setConflict(null);
                  }}
                  className="rounded-xl bg-[#FF5A36] px-4 py-2 text-sm font-semibold text-white hover:bg-[#E64827]"
                >
                  Replace Cart
                </button>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Animated Toast Stack */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex max-w-sm flex-col gap-2">
        <AnimatePresence>
          {toasts.map((tItem) => (
            <motion.div
              key={tItem.id}
              initial={{ opacity: 0, y: 18, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.94 }}
              transition={{ type: "spring", stiffness: 420, damping: 28 }}
              className={`pointer-events-auto rounded-2xl border px-4 py-3 text-sm font-semibold shadow-xl backdrop-blur-md ${
                tItem.tone === "success"
                  ? "border-emerald-300/60 bg-emerald-600/95 text-white"
                  : tItem.tone === "error"
                  ? "border-rose-300/60 bg-rose-600/95 text-white"
                  : "border-slate-700/70 bg-slate-900/95 text-white dark:border-slate-600"
              }`}
            >
              {tItem.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
