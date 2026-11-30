"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookmarkCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Unlock,
  Users,
  Wallet,
} from "lucide-react";
import { DietaryBadge } from "@/components/common/DietaryBadge";
import { useApp } from "@/components/providers/AppProvider";
import { formatINR } from "@/lib/format";
import { computeOrderQuote } from "@/lib/pricing";
import type { GroupCart, MenuItem, Restaurant, SplitMode } from "@/lib/types";

export function GroupOrderRoom({ code }: { code: string }) {
  const router = useRouter();
  const { user, setIsAuthModalOpen, showToast } = useApp();

  const [groupCart, setGroupCart] = useState<GroupCart | null>(null);
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  const [participantName, setParticipantName] = useState(user?.name || "Guest Friend");
  const [addingId, setAddingId] = useState<string | null>(null);
  const [newHeadcount, setNewHeadcount] = useState("4");
  const [cloning, setCloning] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (user?.name) setParticipantName(user.name);
  }, [user?.name]);

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const loadRoom = useCallback(async () => {
    const res = await fetch(`/api/group-carts/${code}`, { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setGroupCart(data.groupCart);
      if (data.groupCart?.targetHeadcount) {
        setNewHeadcount(String(data.groupCart.targetHeadcount));
      }
      setRestaurant(data.restaurant);
      setMenuItems(data.menuItems || []);
    }
    setLoading(false);
  }, [code]);

  useEffect(() => {
    void loadRoom();
    const timer = setInterval(() => void loadRoom(), 4000);
    return () => clearInterval(timer);
  }, [loadRoom]);

  const handleCopyInvite = () => {
    const url = typeof window !== "undefined" ? window.location.href : code;
    void navigator.clipboard?.writeText(url);
    setCopied(true);
    showToast("Copied Office Lunch invite link!", "success");
    setTimeout(() => setCopied(false), 1800);
  };

  const handlePatchRoom = async (payload: Record<string, unknown>, successMsg: string) => {
    const res = await fetch(`/api/group-carts/${code}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (res.ok && data.groupCart) {
      setGroupCart(data.groupCart);
      showToast(successMsg, "success");
    } else {
      showToast(data.error || "Action not permitted", "error");
    }
  };

  const handleAddDish = async (item: MenuItem) => {
    setAddingId(item.id);
    try {
      const res = await fetch(`/api/group-carts/${code}/items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          participantName: participantName.trim() || "Guest Friend",
          menuItemId: item.id,
          quantity: 1,
          selectedModifiers: item.modifierGroups
            .filter((g) => g.required && g.options.length > 0)
            .map((g) => ({
              groupId: g.id,
              groupTitle: g.title,
              optionId: g.options[0].id,
              optionName: g.options[0].name,
              pricePaise: g.options[0].pricePaise,
            })),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setGroupCart(data.groupCart);
        showToast(`Added ${item.name} for ${participantName}`, "success");
      } else {
        showToast(data.error || "Could not add dish", "error");
      }
    } finally {
      setAddingId(null);
    }
  };

  const handleRemoveItem = async (itemId: string) => {
    const res = await fetch(`/api/group-carts/${code}/items?itemId=${encodeURIComponent(itemId)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      const data = await res.json();
      setGroupCart(data.groupCart);
    }
  };

  const handleOrderTogetherAgain = async () => {
    if (!groupCart) return;
    if (!user) {
      setIsAuthModalOpen(true);
      return;
    }
    setCloning(true);
    try {
      const res = await fetch("/api/group-carts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cloneFromGroupId: groupCart.id,
          newHeadcount: Math.max(1, Number(newHeadcount) || groupCart.targetHeadcount || 4),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not clone group room", "error");
        return;
      }
      showToast("Fresh team lunch created with same kitchen & budget!", "success");
      router.push(`/group/${data.groupCart.code}`);
    } finally {
      setCloning(false);
    }
  };

  const splitBreakdown = useMemo(() => {
    if (!groupCart || !restaurant) return null;
    const quote = computeOrderQuote({
      items: groupCart.items.map((i) => ({ unitPricePaise: i.unitPricePaise, quantity: i.quantity })),
      restaurant,
    });

    const byPerson = new Map<string, { name: string; itemTotalPaise: number; count: number }>();
    for (const item of groupCart.items) {
      const cur = byPerson.get(item.participantName) || {
        name: item.participantName,
        itemTotalPaise: 0,
        count: 0,
      };
      cur.itemTotalPaise += item.unitPricePaise * item.quantity;
      cur.count += item.quantity;
      byPerson.set(item.participantName, cur);
    }

    const people = Array.from(byPerson.values());
    const overheadPaise = quote.deliveryFeePaise + quote.platformFeePaise + quote.gstPaise;

    return {
      quote,
      people: people.map((p) => {
        let sharePaise = quote.grossTotalPaise;
        if (groupCart.splitMode === "host_pays") {
          sharePaise = p.name === groupCart.hostName ? quote.grossTotalPaise : 0;
        } else if (groupCart.splitMode === "equal_split") {
          sharePaise = Math.round(quote.grossTotalPaise / Math.max(1, people.length));
        } else {
          const proportion = quote.subtotalPaise > 0 ? p.itemTotalPaise / quote.subtotalPaise : 0;
          sharePaise = p.itemTotalPaise + Math.round(overheadPaise * proportion);
        }
        return { ...p, sharePaise };
      }),
    };
  }, [groupCart, restaurant]);

  const rosterStatus = useMemo(() => {
    if (!groupCart) return [];
    const names = new Set<string>([
      groupCart.hostName,
      ...(groupCart.invitedMembers || []),
      ...groupCart.items.map((i) => i.participantName),
      ...(groupCart.readyParticipants || []).map((r) => r.participantName),
    ]);
    return Array.from(names)
      .filter(Boolean)
      .map((name) => {
        const ready = (groupCart.readyParticipants || []).some(
          (r) => r.ready && r.participantName.toLowerCase() === name.toLowerCase()
        );
        const itemCount = groupCart.items
          .filter((i) => i.participantName.toLowerCase() === name.toLowerCase())
          .reduce((s, i) => s + i.quantity, 0);
        return { name, ready, itemCount };
      });
  }, [groupCart]);

  const deadlineText = useMemo(() => {
    if (!groupCart?.orderDeadlineAt) return null;
    const diffMs = new Date(groupCart.orderDeadlineAt).getTime() - nowMs;
    if (diffMs <= 0) return "Ordering deadline reached";
    const totalSec = Math.floor(diffMs / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return hrs > 0 ? `${hrs}h ${mins}m left` : `${mins}m ${String(secs).padStart(2, "0")}s left`;
  }, [groupCart?.orderDeadlineAt, nowMs]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
        Loading group order room...
      </div>
    );
  }

  if (!groupCart || !restaurant) {
    return (
      <div className="mx-auto max-w-xl p-10 text-center">
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Group room not found</h2>
        <Link href="/" className="mt-4 inline-block text-sm font-bold text-[#FF5A36]">
          Back to Restaurants
        </Link>
      </div>
    );
  }

  const isHost = Boolean(user && user.id === groupCart.hostUserId);
  const amIReady = (groupCart.readyParticipants || []).some(
    (r) => r.ready && r.participantName.toLowerCase() === (participantName.trim() || "").toLowerCase()
  );
  const readyCount = rosterStatus.filter((m) => m.ready).length;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Group & Office Lunch Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF1ED] px-3 py-1 text-xs font-bold text-[#FF5A36] dark:bg-[#2a1714]">
              <Users className="h-3.5 w-3.5" />
              {groupCart.isOfficeLunch ? "Office Lunch Mode" : "Collaborative Group Cart"}
            </span>
            <span className="rounded-full bg-slate-100 px-3 py-1 font-mono text-xs font-extrabold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
              {groupCart.code}
            </span>
            {groupCart.perPersonBudgetPaise ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                <Wallet className="h-3.5 w-3.5" />
                {formatINR(groupCart.perPersonBudgetPaise)} / person budget
              </span>
            ) : null}
            {deadlineText ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <Clock className="h-3.5 w-3.5" />
                {deadlineText}
              </span>
            ) : null}
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            {groupCart.title || groupCart.restaurantName}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Kitchen: <span className="font-bold text-slate-700 dark:text-slate-200">{groupCart.restaurantName}</span> • Host:{" "}
            <span className="font-semibold text-slate-800 dark:text-slate-200">{groupCart.hostName}</span> • Status:{" "}
            <span
              className={`font-bold uppercase ${
                groupCart.status === "open"
                  ? "text-emerald-600 dark:text-emerald-400"
                  : groupCart.status === "locked"
                  ? "text-amber-600"
                  : "text-slate-500"
              }`}
            >
              {groupCart.status}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadRoom()}
            className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            title="Refresh group items"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleCopyInvite}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-800 hover:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            Copy Invite Link
          </button>
          {isHost && groupCart.status !== "checked_out" ? (
            <button
              type="button"
              onClick={() =>
                void handlePatchRoom(
                  { status: groupCart.status === "open" ? "locked" : "open" },
                  groupCart.status === "open" ? "Cart locked for checkout" : "Cart reopened"
                )
              }
              className="flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-extrabold text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
              {groupCart.status === "open" ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              {groupCart.status === "open" ? "Lock Cart" : "Unlock Cart"}
            </button>
          ) : null}
          {groupCart.items.length > 0 && groupCart.status !== "checked_out" ? (
            <button
              type="button"
              onClick={() => router.push(`/checkout?group=${groupCart.code}`)}
              className="flex items-center gap-2 rounded-xl bg-[#FF5A36] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#E64827]"
            >
              <span>Checkout Group Cart</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Office Lunch Checklist + Reusable Repeat Controls */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Team Readiness Roster ({readyCount}/{rosterStatus.length} Ready)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Members click Ready when done choosing so the host knows when to lock the cart.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                void handlePatchRoom(
                  {
                    action: "toggle_ready",
                    participantName: participantName.trim() || "Guest Friend",
                    ready: !amIReady,
                  },
                  !amIReady ? "Marked you as Ready!" : "Marked you as still choosing"
                )
              }
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                amIReady
                  ? "bg-emerald-600 text-white hover:bg-emerald-700"
                  : "border border-emerald-600 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/40 dark:text-emerald-300"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {amIReady ? "I'm Ready ✓" : "Mark I'm Ready"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {rosterStatus.map((member) => (
              <div
                key={member.name}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${
                  member.ready
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-amber-200 bg-amber-50/70 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
                }`}
              >
                {member.ready ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                <span>{member.name}</span>
                <span className="text-[10px] opacity-75">
                  {member.ready ? "Ready" : member.itemCount > 0 ? `${member.itemCount} items • Choosing` : "Still choosing"}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Save Reusable Team Template + Order Together Again */}
        <div className="flex flex-col justify-between space-y-3 rounded-3xl border border-indigo-200 bg-indigo-50/50 p-5 lg:col-span-4 dark:border-indigo-900/50 dark:bg-indigo-950/20">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-indigo-950 dark:text-indigo-200">
                Repeat Office Lunch
              </span>
              {isHost ? (
                <button
                  type="button"
                  onClick={() =>
                    void handlePatchRoom(
                      { isReusableTemplate: !groupCart.isReusableTemplate },
                      groupCart.isReusableTemplate
                        ? "Removed from reusable templates"
                        : "Saved as reusable team template!"
                    )
                  }
                  className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold ${
                    groupCart.isReusableTemplate
                      ? "bg-indigo-600 text-white"
                      : "border border-indigo-300 bg-white text-indigo-700"
                  }`}
                >
                  <BookmarkCheck className="h-3 w-3" />
                  {groupCart.isReusableTemplate ? "Saved Template" : "Save Template"}
                </button>
              ) : null}
            </div>
            <p className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
              Start a fresh session with the same kitchen, members & per-person budget for a new headcount:
            </p>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-indigo-950 dark:text-indigo-200">Headcount:</label>
            <input
              type="number"
              min={1}
              max={60}
              value={newHeadcount}
              onChange={(e) => setNewHeadcount(e.target.value)}
              className="w-16 rounded-xl border border-indigo-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={cloning}
              onClick={() => void handleOrderTogetherAgain()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-extrabold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {cloning ? "Cloning..." : "Order Together Again"}
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Add Dishes */}
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              Your Display Name for This Order
            </label>
            <input
              type="text"
              value={participantName}
              onChange={(e) => setParticipantName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              placeholder="Enter your name..."
            />
          </div>

          <div className="space-y-3">
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
              Add Dishes from {groupCart.restaurantName}
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {menuItems.map((item) => {
                const overCap = Boolean(
                  groupCart.perPersonBudgetPaise && item.pricePaise > groupCart.perPersonBudgetPaise
                );
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <DietaryBadge tag={item.dietaryTag} />
                        <h3 className="truncate text-xs font-bold text-slate-900 dark:text-white">{item.name}</h3>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <p className="font-mono text-xs font-extrabold text-slate-800 dark:text-slate-200">
                          {formatINR(item.pricePaise)}
                        </p>
                        {overCap ? (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                            Above Cap
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={addingId === item.id || groupCart.status !== "open"}
                      onClick={() => void handleAddDish(item)}
                      className="flex shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-[#FF5A36] disabled:opacity-50 dark:bg-[#FF5A36]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Participant Breakdown & Split Calculator */}
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">Split Mode & Summary</h2>
              <select
                value={groupCart.splitMode}
                onChange={(e) =>
                  void handlePatchRoom(
                    { splitMode: e.target.value as SplitMode },
                    "Updated split calculation mode"
                  )
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-[#FF5A36] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="itemized">Itemized Per Person</option>
                <option value="equal_split">Equal Split</option>
                <option value="host_pays">Host Pays All</option>
              </select>
            </div>

            {splitBreakdown && splitBreakdown.people.length > 0 ? (
              <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-800">
                {splitBreakdown.people.map((person) => {
                  const overBudget = Boolean(
                    groupCart.perPersonBudgetPaise && person.sharePaise > groupCart.perPersonBudgetPaise
                  );
                  return (
                    <div key={person.name} className="flex items-center justify-between text-xs">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white">{person.name}</span>
                        <span className="ml-1.5 text-slate-500 dark:text-slate-400">({person.count} items)</span>
                        {overBudget ? (
                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950 dark:text-rose-300">
                            Over budget
                          </span>
                        ) : null}
                      </div>
                      <span
                        className={`font-mono font-extrabold ${
                          overBudget ? "text-rose-600" : "text-[#FF5A36]"
                        }`}
                      >
                        {formatINR(person.sharePaise)}
                      </span>
                    </div>
                  );
                })}
                <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-xs font-bold text-slate-900 dark:border-slate-700 dark:text-white">
                  <span>Estimated Total (incl. GST & fees)</span>
                  <span className="font-mono text-sm">
                    {formatINR(splitBreakdown.quote.grossTotalPaise)}
                  </span>
                </div>
              </div>
            ) : null}

            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Group Cart Items ({groupCart.items.length})
              </h3>
              {groupCart.items.length === 0 ? (
                <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  No dishes added yet. Add dishes on the left!
                </p>
              ) : (
                groupCart.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 p-2.5 dark:border-slate-800"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                        {item.quantity}× {item.itemName}
                      </p>
                      <p className="text-[11px] font-medium text-[#FF5A36]">
                        Added by {item.participantName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-200">
                        {formatINR(item.unitPricePaise * item.quantity)}
                      </span>
                      {groupCart.status === "open" ? (
                        <button
                          type="button"
                          onClick={() => void handleRemoveItem(item.id)}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
