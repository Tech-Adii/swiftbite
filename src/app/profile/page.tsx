"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Award, Bell, CheckCircle2, Heart, Info, MapPin, Navigation, Plus, Trash2, Wallet } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { formatDateTime, formatINR } from "@/lib/format";
import { t } from "@/lib/i18n";
import { loadRazorpayCheckoutScript } from "@/lib/razorpay-client";
import type { NotificationPrefs, Restaurant, WalletTransaction } from "@/lib/types";

export default function ProfilePage() {
  const {
    user,
    locale,
    confirmedPin,
    setIsDoorMapOpen,
    addresses,
    razorpayInfo,
    refreshSession,
    setIsAuthModalOpen,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<"wallet" | "addresses" | "notifications" | "favorites">("wallet");
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [favorites, setFavorites] = useState<Restaurant[]>([]);
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>({
    kitchenAccepted: true,
    etaChanged: true,
    riderArrived: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [topupRupees, setTopupRupees] = useState(500);
  const [toppingUp, setToppingUp] = useState(false);

  const [newLabel, setNewLabel] = useState("Home");
  const [newLine1, setNewLine1] = useState("");
  const [newGateName, setNewGateName] = useState("");
  const [newCity, setNewCity] = useState("Bengaluru");
  const [newPincode, setNewPincode] = useState("560038");

  useEffect(() => {
    if (!user) return;
    if (user.notificationPrefs) setNotifPrefs(user.notificationPrefs);
    fetch("/api/wallet", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.transactions) setTransactions(d.transactions);
      });
    fetch("/api/favorites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.favorites) setFavorites(d.favorites);
      });
    fetch("/api/notifications", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.prefs) setNotifPrefs(d.prefs);
      });
  }, [user]);

  const handleTogglePref = async (key: keyof NotificationPrefs) => {
    const next = { ...notifPrefs, [key]: !notifPrefs[key] };
    setNotifPrefs(next);
    setSavingPrefs(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prefs: next }),
      });
      if (res.ok) {
        await refreshSession();
        showToast("Order notification preferences saved", "success");
      }
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleStartTopup = async () => {
    if (!razorpayInfo.configured) {
      showToast("Online wallet top-ups activate once Razorpay keys are saved in razorpay-keys.json.", "info");
      return;
    }

    setToppingUp(true);
    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "topup_create", amountRupees: topupRupees }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not start top-up", "error");
        return;
      }

      const rz = data.razorpayOrder;
      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded) {
        showToast("Could not load Razorpay Checkout SDK", "error");
        return;
      }

      const RazorpayCtor = (
        window as unknown as {
          Razorpay: new (opts: Record<string, unknown>) => { open: () => void };
        }
      ).Razorpay;

      new RazorpayCtor({
        key: rz.keyId,
        amount: rz.amountPaise,
        currency: "INR",
        name: "SwiftBite Wallet",
        description: "SwiftWallet Top-Up",
        order_id: rz.razorpayOrderId,
        prefill: { name: user?.name, email: user?.email, contact: user?.phone },
        theme: { color: "#FF5A36" },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/wallet", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "topup_verify",
              amountPaise: rz.amountPaise,
              razorpayOrderId: resp.razorpay_order_id,
              razorpayPaymentId: resp.razorpay_payment_id,
              razorpaySignature: resp.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (verifyRes.ok) {
            setTransactions(verifyData.transactions || []);
            await refreshSession();
            showToast(`Added ${formatINR(rz.amountPaise)} to SwiftWallet!`, "success");
          } else {
            showToast(verifyData.error || "Top-up verification failed", "error");
          }
        },
      }).open();
    } finally {
      setToppingUp(false);
    }
  };

  const handleRedeemPoints = async () => {
    const res = await fetch("/api/wallet", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "redeem_points", pointsToRedeem: 100 }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || "Cannot redeem points", "error");
      return;
    }
    setTransactions(data.transactions || []);
    await refreshSession();
    showToast("Redeemed 100 Loyalty Points for ₹50 wallet credit!", "success");
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/addresses", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: newLabel,
        line1: newLine1,
        city: newCity,
        pincode: newPincode,
        lat: confirmedPin?.lat,
        lng: confirmedPin?.lng,
        gateName: newGateName || confirmedPin?.gateName,
        deliveryNote: confirmedPin?.landmark,
        pinConfirmed: Boolean(confirmedPin),
        isDefault: true,
      }),
    });
    if (res.ok) {
      setNewLine1("");
      setNewGateName("");
      await refreshSession();
      showToast("Address saved with pin coordinates", "success");
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const res = await fetch(`/api/addresses?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) await refreshSession();
  };

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">Account, Wallet & Alerts</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Sign in to manage your SwiftWallet, Loyalty Points, order alert preferences, and confirmed delivery pins.
        </p>
        <button
          type="button"
          onClick={() => setIsAuthModalOpen(true)}
          className="rounded-2xl bg-[#FF5A36] px-6 py-3 text-sm font-bold text-white hover:bg-[#E64827]"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">{user.name}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {user.email} • {user.phone || "No phone set"}
          </p>
        </div>
        <div className="flex gap-3">
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 dark:border-emerald-800 dark:bg-emerald-950/40">
            <p className="text-[11px] font-bold uppercase text-emerald-700 dark:text-emerald-300">SwiftWallet</p>
            <p className="font-mono text-lg font-extrabold text-emerald-900 dark:text-emerald-200">
              {formatINR(user.walletBalancePaise)}
            </p>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 dark:border-amber-800 dark:bg-amber-950/40">
            <p className="text-[11px] font-bold uppercase text-amber-700 dark:text-amber-300">Loyalty Points</p>
            <p className="font-mono text-lg font-extrabold text-amber-900 dark:text-amber-200">
              {user.loyaltyPoints} pts
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "wallet" as const, label: "Wallet & Loyalty", icon: Wallet },
          { id: "addresses" as const, label: `Saved Addresses (${addresses.length})`, icon: MapPin },
          { id: "notifications" as const, label: "Order Notifications", icon: Bell },
          { id: "favorites" as const, label: `Favorites (${favorites.length})`, icon: Heart },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold transition ${
                tab === item.id
                  ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900"
                  : "border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "wallet" ? (
        <div className="grid gap-6 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Add Money to SwiftWallet
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {[250, 500, 1000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopupRupees(amt)}
                    className={`rounded-xl border py-2 font-mono text-xs font-bold ${
                      topupRupees === amt
                        ? "border-[#FF5A36] bg-[#FFF1ED] text-[#FF5A36] dark:bg-[#2a1714]"
                        : "border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
              {razorpayInfo.configured ? (
                <button
                  type="button"
                  disabled={toppingUp}
                  onClick={() => void handleStartTopup()}
                  className="w-full rounded-2xl bg-[#2B84EA] py-3 text-xs font-extrabold text-white hover:bg-[#1E6FCC] disabled:opacity-60"
                >
                  {toppingUp ? "Opening Razorpay..." : `Add ₹${topupRupees} via Razorpay`}
                </button>
              ) : (
                <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-300">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Configure your Razorpay keys in <code className="font-mono">razorpay-keys.json</code> to
                    enable online wallet top-ups.
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-amber-500" />
                <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Redeem Loyalty Points</h2>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convert 100 Loyalty Points into ₹50 instant SwiftWallet balance.
              </p>
              <button
                type="button"
                disabled={user.loyaltyPoints < 100}
                onClick={() => void handleRedeemPoints()}
                className="w-full rounded-xl bg-slate-900 py-2.5 text-xs font-bold text-white hover:bg-[#FF5A36] disabled:opacity-40 dark:bg-white dark:text-slate-900"
              >
                Redeem 100 pts → ₹50 Credit
              </button>
            </div>
          </div>

          <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 md:col-span-7 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Wallet Ledger</h2>
            {transactions.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">No wallet transactions yet.</p>
            ) : (
              <div className="space-y-2.5">
                {transactions.map((tx) => {
                  const isPlus = tx.type !== "debit";
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/70"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{tx.description}</p>
                        <p className="text-[11px] text-slate-400">{formatDateTime(tx.createdAt)}</p>
                      </div>
                      <span
                        className={`font-mono text-sm font-extrabold ${
                          isPlus ? "text-emerald-600" : "text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {isPlus ? "+" : "-"}
                        {formatINR(tx.amountPaise)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === "addresses" ? (
        <div className="grid gap-6 md:grid-cols-12">
          <form
            onSubmit={handleAddAddress}
            className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 md:col-span-5 dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-slate-900 dark:text-white">
                <Plus className="h-4 w-4 text-[#FF5A36]" />
                New Delivery Address
              </h2>
              <button
                type="button"
                onClick={() => setIsDoorMapOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline dark:text-emerald-400"
              >
                <Navigation className="h-3.5 w-3.5" />
                Drop Pin First
              </button>
            </div>
            <input
              type="text"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="Label (Home / Work)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              required
              value={newLine1}
              onChange={(e) => setNewLine1(e.target.value)}
              placeholder="Building, Street, Area"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <input
              type="text"
              value={newGateName}
              onChange={(e) => setNewGateName(e.target.value)}
              placeholder="Apartment Gate / Tower (optional)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={newCity}
                onChange={(e) => setNewCity(e.target.value)}
                placeholder="City"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <input
                type="text"
                required
                value={newPincode}
                onChange={(e) => setNewPincode(e.target.value)}
                placeholder="Pincode"
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-[#FF5A36] py-2.5 text-xs font-bold text-white hover:bg-[#E64827]"
            >
              Save Address
            </button>
          </form>

          <div className="space-y-3 md:col-span-7">
            {addresses.map((a) => (
              <div
                key={a.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold uppercase text-[#FF5A36]">{a.label}</span>
                    {a.pinConfirmed ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Door Pin Verified
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 font-bold text-slate-900 dark:text-white">{a.line1}</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {a.city} — {a.pincode}
                    {a.gateName ? ` • ${a.gateName}` : ""}
                  </p>
                  {a.deliveryNote ? (
                    <p className="text-[11px] text-slate-400">Landmark: {a.deliveryNote}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteAddress(a.id)}
                  className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "notifications" ? (
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Order Progress Notifications
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Choose exactly which milestone alerts SwiftBite sends to your header inbox.
            </p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {[
              {
                key: "kitchenAccepted" as const,
                title: t(locale, "notifAccepted"),
                desc: "Instant alert as soon as a kitchen partner accepts and starts cooking your order.",
              },
              {
                key: "etaChanged" as const,
                title: t(locale, "notifEtaChanged"),
                desc: "Notifies if prep busy delay or rider delay shifts your estimated delivery time.",
              },
              {
                key: "riderArrived" as const,
                title: t(locale, "notifRiderArrived"),
                desc: "Alert when your delivery partner arrives outside your confirmed apartment gate.",
              },
            ].map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">{item.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.desc}</p>
                </div>
                <input
                  type="checkbox"
                  disabled={savingPrefs}
                  checked={notifPrefs[item.key]}
                  onChange={() => void handleTogglePref(item.key)}
                  className="h-5 w-5 accent-[#FF5A36]"
                />
              </label>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "favorites" ? (
        favorites.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            No favorite restaurants saved yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
            {favorites.map((r) => (
              <Link
                key={r.id}
                href={`/restaurants/${r.slug}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white transition hover:border-[#FF5A36] dark:border-slate-800 dark:bg-slate-900"
              >
                <img src={r.coverImage} alt={r.name} className="h-36 w-full object-cover" />
                <div className="p-4">
                  <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{r.name}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{r.cuisines.join(" • ")}</p>
                </div>
              </Link>
            ))}
          </div>
        )
      ) : null}
    </div>
  );
}
