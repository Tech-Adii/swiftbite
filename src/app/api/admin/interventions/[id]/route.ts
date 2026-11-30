import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import {
  getActiveSessionContext,
  getFullSupabaseOrder,
  sendOrderNotification,
} from "@/lib/supabase/helpers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase" || ctx.user.role !== "admin") {
      return NextResponse.json({ error: "Administrator access required." }, { status: 403 });
    }

    const order = await getFullSupabaseOrder(ctx.supabase, id);
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 });

    const body = (await req.json()) as {
      action?: "resolve" | "extend_eta" | "credit_goodwill";
      note?: string;
      extraMins?: number;
      goodwillRupees?: number;
    };

    const nowIso = new Date().toISOString();

    if (body.action === "extend_eta") {
      const mins = Math.max(5, Math.min(45, Math.round(body.extraMins || 15)));
      const baseMs = order.estimatedDeliveryAt
        ? new Date(order.estimatedDeliveryAt).getTime()
        : Date.now() + 15 * 60_000;
      const nextEta = new Date((Number.isFinite(baseMs) ? baseMs : Date.now()) + mins * 60_000).toISOString();

      await ctx.supabase
        .from("sb_orders")
        .update({
          estimated_delivery_at: nextEta,
          needs_intervention: false,
          intervention_note: body.note || `Ops extended ETA by ${mins}m`,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await sendOrderNotification(ctx.supabase, {
        userId: order.userId,
        orderId: order.id,
        notifType: "eta_changed",
        title: `Ops updated ETA for #${order.orderNumber}`,
        body: body.note || `Delivery window adjusted +${mins} mins.`,
      });
    } else if (body.action === "credit_goodwill") {
      const amountPaise = Math.max(2500, Math.min(50000, Math.round((body.goodwillRupees || 50) * 100)));
      const { data: customerProf } = await ctx.supabase
        .from("sb_profiles")
        .select("wallet_balance_paise")
        .eq("id", order.userId)
        .maybeSingle();

      await ctx.supabase
        .from("sb_profiles")
        .update({
          wallet_balance_paise: Number(customerProf?.wallet_balance_paise || 0) + amountPaise,
          updated_at: nowIso,
        })
        .eq("id", order.userId);

      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: order.userId,
        type: "cashback",
        amount_paise: amountPaise,
        description: `Delay compensation credit for Order #${order.orderNumber}`,
        reference_id: order.id,
      });

      await ctx.supabase
        .from("sb_orders")
        .update({
          needs_intervention: false,
          intervention_note: `Issued ₹${Math.round(amountPaise / 100)} delay goodwill credit`,
          updated_at: nowIso,
        })
        .eq("id", order.id);

      await ctx.supabase.from("sb_order_events").insert({
        id: makeId("ev"),
        order_id: order.id,
        status: order.status,
        title: "Support Intervention Completed",
        description: `Ops credited ₹${Math.round(amountPaise / 100)} to SwiftWallet.`,
        actor_role: "admin",
      });
    } else {
      await ctx.supabase
        .from("sb_orders")
        .update({
          needs_intervention: false,
          intervention_note: body.note || "Resolved by Admin Ops",
          updated_at: nowIso,
        })
        .eq("id", order.id);
    }

    return NextResponse.json({ order: await getFullSupabaseOrder(ctx.supabase, order.id) });
  } catch (err) {
    console.error("PATCH /api/admin/interventions/[id] error:", err);
    return NextResponse.json({ error: "Intervention update failed." }, { status: 500 });
  }
}
