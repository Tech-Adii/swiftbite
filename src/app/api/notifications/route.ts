import { NextResponse } from "next/server";
import { getActiveSessionContext } from "@/lib/supabase/helpers";
import type { NotificationPrefs, OrderNotification } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") {
    return NextResponse.json({ notifications: [], unreadCount: 0, prefs: null });
  }

  const { data: rows } = await ctx.supabase
    .from("sb_order_notifications")
    .select("*")
    .eq("user_id", ctx.user.id)
    .order("created_at", { ascending: false })
    .limit(25);

  const notifications: OrderNotification[] = (rows || []).map((r) => ({
    id: String(r.id),
    userId: String(r.user_id),
    orderId: String(r.order_id),
    notifType: r.notif_type as OrderNotification["notifType"],
    title: String(r.title),
    body: String(r.body),
    isRead: Boolean(r.is_read),
    createdAt: String(r.created_at),
  }));

  return NextResponse.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
    prefs: ctx.user.notificationPrefs || {
      kitchenAccepted: true,
      etaChanged: true,
      riderArrived: true,
    },
  });
}

export async function PATCH(req: Request) {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = (await req.json()) as {
    markAllRead?: boolean;
    notificationId?: string;
    prefs?: Partial<NotificationPrefs>;
  };

  if (body.markAllRead) {
    await ctx.supabase
      .from("sb_order_notifications")
      .update({ is_read: true })
      .eq("user_id", ctx.user.id)
      .eq("is_read", false);
  } else if (body.notificationId) {
    await ctx.supabase
      .from("sb_order_notifications")
      .update({ is_read: true })
      .eq("id", body.notificationId)
      .eq("user_id", ctx.user.id);
  }

  let nextPrefs = ctx.user.notificationPrefs || {
    kitchenAccepted: true,
    etaChanged: true,
    riderArrived: true,
  };
  if (body.prefs) {
    nextPrefs = {
      kitchenAccepted: body.prefs.kitchenAccepted ?? nextPrefs.kitchenAccepted,
      etaChanged: body.prefs.etaChanged ?? nextPrefs.etaChanged,
      riderArrived: body.prefs.riderArrived ?? nextPrefs.riderArrived,
    };
    await ctx.supabase
      .from("sb_profiles")
      .update({ notification_prefs_json: nextPrefs, updated_at: new Date().toISOString() })
      .eq("id", ctx.user.id);
  }

  return NextResponse.json({ ok: true, prefs: nextPrefs });
}
