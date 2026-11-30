"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  BadgePercent,
  Bell,
  Bike,
  ChefHat,
  ChevronDown,
  Compass,
  Flame,
  Languages,
  LogOut,
  MapPin,
  Moon,
  Package,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  User,
  Wallet,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR } from "@/lib/format";
import { t } from "@/lib/i18n";

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    theme,
    toggleTheme,
    locale,
    toggleLocale,
    confirmedPin,
    setIsDoorMapOpen,
    notifications,
    unreadNotifCount,
    markNotificationsRead,
    logout,
    cartCount,
    cartSubtotalPaise,
    setIsCartOpen,
    setIsAuthModalOpen,
    setIsCommandOpen,
  } = useApp();

  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [notifMenuOpen, setNotifMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/95 backdrop-blur-xl transition-colors dark:border-slate-800 dark:bg-slate-900/95">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        {/* Left: Brand + Interactive Door Pin Location Selector */}
        <div className="flex min-w-0 shrink items-center gap-2 sm:gap-3">
          <Link href="/" className="group flex shrink-0 items-center gap-2">
            <motion.span
              whileHover={{ rotate: -8, scale: 1.06 }}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#FF5A36] to-[#FF7E5F] text-white shadow-md shadow-[#FF5A36]/25"
            >
              <Flame className="h-5 w-5" />
            </motion.span>
            <span className="text-lg font-black tracking-tight text-slate-900 dark:text-white">
              Swift<span className="text-[#FF5A36]">Bite</span>
            </span>
          </Link>

          {/* Clickable Pin Location Pill -> Opens Interactive MapLibre Doorstep Checker */}
          <button
            type="button"
            onClick={() => setIsDoorMapOpen(true)}
            className="hidden min-w-0 items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50 px-2.5 py-1.5 text-xs transition hover:border-[#FF5A36]/60 hover:bg-white md:flex dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-800/80"
            title={t(locale, "canKitchenDeliver")}
          >
            <MapPin className={`h-3.5 w-3.5 shrink-0 ${confirmedPin.confirmed ? "text-emerald-500" : "text-[#FF5A36]"}`} />
            <span className="truncate font-bold text-slate-900 underline decoration-[#FF5A36] decoration-2 underline-offset-4 dark:text-white">
              {confirmedPin.area}
            </span>
            <span className="hidden max-w-[110px] truncate text-slate-500 xl:inline dark:text-slate-400">
              {confirmedPin.gateName ? `${confirmedPin.gateName} • ${confirmedPin.line1}` : confirmedPin.line1}
            </span>
            <span className="shrink-0 rounded-full bg-[#FFF1ED] px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF5A36] dark:bg-[#2a1714]">
              {confirmedPin.confirmed ? "Pinned" : "Map"}
            </span>
          </button>
        </div>

        {/* Center: Search Trigger */}
        <button
          type="button"
          onClick={() => setIsCommandOpen(true)}
          className="hidden min-w-0 max-w-[260px] flex-1 items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-xs text-slate-500 transition hover:border-[#FF5A36]/50 hover:bg-white lg:flex xl:max-w-xs dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-400 dark:hover:bg-slate-800"
        >
          <span className="flex items-center gap-2 truncate font-medium">
            <Search className="h-4 w-4 shrink-0 text-[#FF5A36]" />
            <span className="truncate">Search dish or kitchen...</span>
          </span>
          <kbd className="shrink-0 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-400 dark:border-slate-700 dark:bg-slate-900">
            Ctrl K
          </kbd>
        </button>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Mobile Map Pin & Search Buttons */}
          <button
            type="button"
            onClick={() => setIsDoorMapOpen(true)}
            aria-label="Pin door on map"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-[#FF5A36] md:hidden dark:border-slate-700 dark:bg-slate-800"
          >
            <Compass className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setIsCommandOpen(true)}
            aria-label="Search"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 lg:hidden dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Search className="h-4 w-4" />
          </button>

          <Link
            href="/#offers"
            className="hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold text-slate-700 transition hover:text-[#FF5A36] xl:flex dark:text-slate-200"
          >
            <BadgePercent className="h-4 w-4 text-[#FF5A36]" />
            {t(locale, "offers")}
          </Link>

          <Link
            href="/orders"
            className={`hidden items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-bold transition sm:flex ${
              pathname.startsWith("/orders")
                ? "text-[#FF5A36]"
                : "text-slate-700 hover:text-[#FF5A36] dark:text-slate-200"
            }`}
          >
            <Package className="h-4 w-4" />
            {t(locale, "orders")}
          </Link>

          {/* Language Toggle EN / ಕನ್ನಡ */}
          <button
            type="button"
            onClick={toggleLocale}
            aria-label="Toggle language between English and Kannada"
            title={locale === "en" ? "Switch to ಕನ್ನಡ (Kannada)" : "Switch to English"}
            className="flex h-9 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-extrabold text-slate-700 transition hover:border-[#FF5A36]/50 hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <Languages className="h-3.5 w-3.5 text-[#FF5A36]" />
            <span>{locale === "en" ? "EN" : "ಕನ್ನಡ"}</span>
          </button>

          {/* Notification Bell */}
          {user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifMenuOpen((v) => !v);
                  if (unreadNotifCount > 0) void markNotificationsRead();
                }}
                aria-label="Order notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-[#FF5A36]/50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifCount > 0 ? (
                  <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#FF5A36] px-1 text-[9px] font-black text-white">
                    {unreadNotifCount}
                  </span>
                ) : null}
              </button>

              {notifMenuOpen ? (
                <div
                  onMouseLeave={() => setNotifMenuOpen(false)}
                  className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
                >
                  <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2 dark:border-slate-800">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      Order Updates
                    </span>
                    <Link
                      href="/profile"
                      onClick={() => setNotifMenuOpen(false)}
                      className="text-[11px] font-bold text-[#FF5A36] hover:underline"
                    >
                      Preferences
                    </Link>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      No recent order notifications yet.
                    </p>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto">
                      {notifications.slice(0, 8).map((n) => (
                        <Link
                          key={n.id}
                          href={`/orders/${n.orderId}`}
                          onClick={() => setNotifMenuOpen(false)}
                          className="block rounded-xl bg-slate-50 p-2.5 text-xs hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700"
                        >
                          <p className="font-bold text-slate-900 dark:text-white">{n.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">{n.body}</p>
                          <p className="mt-1 text-[10px] text-slate-400">{formatDateTime(n.createdAt)}</p>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Light / Dark Mode Switch */}
          <motion.button
            whileTap={{ scale: 0.92 }}
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-700 transition hover:border-[#FF5A36]/50 hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-amber-400"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </motion.button>

          {/* User Account / Sign In */}
          <div className="relative">
            {user ? (
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white dark:bg-[#FF5A36]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="hidden max-w-[90px] truncate sm:inline">{user.name}</span>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
            ) : (
              <motion.button
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={() => setIsAuthModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 transition hover:border-[#FF5A36] hover:text-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <User className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t(locale, "signIn")}</span>
              </motion.button>
            )}

            {accountMenuOpen && user ? (
              <div
                onMouseLeave={() => setAccountMenuOpen(false)}
                className="absolute right-0 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl dark:border-slate-700 dark:bg-slate-900"
              >
                <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                  <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">{user.name}</p>
                  <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">{user.email}</p>
                  <p className="mt-1 inline-flex items-center gap-1 font-mono text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                    <Wallet className="h-3 w-3" />
                    {formatINR(user.walletBalancePaise)}
                  </p>
                </div>

                <div className="space-y-0.5 py-1.5">
                  <Link
                    href="/profile"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <User className="h-3.5 w-3.5 text-slate-400" />
                    Profile, Wallet & Notification Settings
                  </Link>
                  <Link
                    href="/orders"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Package className="h-3.5 w-3.5 text-slate-400" />
                    Orders & Saved Team Lunches
                  </Link>
                  <Link
                    href="/partner"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ChefHat className="h-3.5 w-3.5 text-[#FF5A36]" />
                    Restaurant Partner Portal
                  </Link>
                  <Link
                    href="/rider"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Bike className="h-3.5 w-3.5 text-emerald-600" />
                    Rider Delivery Dashboard
                  </Link>
                  {user.role === "admin" ? (
                    <Link
                      href="/admin"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-950/40"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Admin Ops & Interventions
                    </Link>
                  ) : null}
                </div>

                <div className="border-t border-slate-100 pt-1 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void logout();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          {/* Cart Button */}
          <motion.button
            whileTap={{ scale: 0.94 }}
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="flex items-center gap-2 rounded-full bg-[#FF5A36] px-3.5 py-2 text-xs font-bold text-white shadow-md shadow-[#FF5A36]/25 transition hover:bg-[#E64827]"
          >
            <ShoppingBag className="h-4 w-4" />
            <motion.span
              key={cartCount}
              initial={{ scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 500, damping: 20 }}
            >
              {cartCount}
            </motion.span>
            {cartSubtotalPaise > 0 ? (
              <span className="hidden border-l border-white/30 pl-2 font-mono sm:inline">
                {formatINR(cartSubtotalPaise)}
              </span>
            ) : null}
          </motion.button>
        </div>
      </div>
    </header>
  );
}
