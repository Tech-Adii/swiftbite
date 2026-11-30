import { NextResponse } from "next/server";
import { createRazorpayOrder, getRazorpayConfig, verifyRazorpaySignature } from "@/lib/razorpay";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbWalletTx } from "@/lib/supabase/helpers";

export async function GET() {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: txRows } = await ctx.supabase
    .from("sb_wallet_transactions")
    .select("*")
    .eq("user_id", ctx.user.id)
    .order("created_at", { ascending: false })
    .limit(30);

  return NextResponse.json({
    walletBalancePaise: ctx.user.walletBalancePaise,
    loyaltyPoints: ctx.user.loyaltyPoints,
    transactions: (txRows || []).map((r) => mapSbWalletTx(r as Record<string, unknown>)),
  });
}

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as {
      action?: "topup_create" | "topup_verify" | "redeem_points";
      amountRupees?: number;
      amountPaise?: number;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      pointsToRedeem?: number;
    };

    if (body.action === "topup_create") {
      const cfg = getRazorpayConfig();
      if (!cfg.isLiveTestMode) {
        return NextResponse.json(
          { error: "Razorpay keys are not configured in razorpay-keys.json yet." },
          { status: 400 }
        );
      }
      const amountPaise = Math.round((body.amountRupees || 0) * 100);
      if (amountPaise < 5000 || amountPaise > 1000000) {
        return NextResponse.json({ error: "Top-up amount must be between ₹50 and ₹10,000." }, { status: 400 });
      }
      const order = await createRazorpayOrder({
        amountPaise,
        receipt: `wallet_${ctx.user.id.slice(0, 12)}_${Date.now()}`,
        notes: { purpose: "wallet_topup", userId: ctx.user.id },
      });
      return NextResponse.json({ razorpayOrder: order });
    }

    if (body.action === "topup_verify") {
      const amountPaise = Math.round(body.amountPaise || 0);
      if (amountPaise < 5000) {
        return NextResponse.json({ error: "Invalid top-up amount." }, { status: 400 });
      }
      const verified = verifyRazorpaySignature({
        razorpayOrderId: body.razorpayOrderId || "",
        razorpayPaymentId: body.razorpayPaymentId || "",
        razorpaySignature: body.razorpaySignature || "",
      });
      if (!verified) {
        return NextResponse.json({ error: "Razorpay signature verification failed." }, { status: 400 });
      }

      const nextBalance = ctx.user.walletBalancePaise + amountPaise;
      await ctx.supabase
        .from("sb_profiles")
        .update({ wallet_balance_paise: nextBalance, updated_at: new Date().toISOString() })
        .eq("id", ctx.user.id);

      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: ctx.user.id,
        type: "credit",
        amount_paise: amountPaise,
        description: "SwiftWallet top-up via Razorpay",
        reference_id: body.razorpayPaymentId || body.razorpayOrderId || null,
      });

      const { data: txRows } = await ctx.supabase
        .from("sb_wallet_transactions")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("created_at", { ascending: false })
        .limit(30);

      return NextResponse.json({
        walletBalancePaise: nextBalance,
        loyaltyPoints: ctx.user.loyaltyPoints,
        transactions: (txRows || []).map((r) => mapSbWalletTx(r as Record<string, unknown>)),
      });
    }

    if (body.action === "redeem_points") {
      const pts = Math.floor(body.pointsToRedeem || 100);
      if (pts < 100 || pts % 100 !== 0) {
        return NextResponse.json({ error: "Redeem loyalty points in multiples of 100." }, { status: 400 });
      }
      if (ctx.user.loyaltyPoints < pts) {
        return NextResponse.json({ error: "Insufficient loyalty points." }, { status: 400 });
      }

      const creditPaise = (pts / 100) * 5000;
      const nextBalance = ctx.user.walletBalancePaise + creditPaise;
      const nextPoints = ctx.user.loyaltyPoints - pts;

      await ctx.supabase
        .from("sb_profiles")
        .update({
          wallet_balance_paise: nextBalance,
          loyalty_points: nextPoints,
          updated_at: new Date().toISOString(),
        })
        .eq("id", ctx.user.id);

      await ctx.supabase.from("sb_wallet_transactions").insert({
        id: makeId("wtx"),
        user_id: ctx.user.id,
        type: "cashback",
        amount_paise: creditPaise,
        description: `Redeemed ${pts} Loyalty Points`,
        reference_id: "loyalty_redeem",
      });

      const { data: txRows } = await ctx.supabase
        .from("sb_wallet_transactions")
        .select("*")
        .eq("user_id", ctx.user.id)
        .order("created_at", { ascending: false })
        .limit(30);

      return NextResponse.json({
        walletBalancePaise: nextBalance,
        loyaltyPoints: nextPoints,
        transactions: (txRows || []).map((r) => mapSbWalletTx(r as Record<string, unknown>)),
      });
    }

    return NextResponse.json({ error: "Unsupported wallet action." }, { status: 400 });
  } catch (err) {
    console.error("POST /api/wallet error:", err);
    return NextResponse.json({ error: "Wallet operation failed." }, { status: 500 });
  }
}
