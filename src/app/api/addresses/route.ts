import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext, mapSbAddress } from "@/lib/supabase/helpers";

export async function GET() {
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data } = await ctx.supabase
    .from("sb_addresses")
    .select("*")
    .eq("user_id", ctx.user.id)
    .order("is_default", { ascending: false });

  return NextResponse.json({
    addresses: (data || []).map((r) => mapSbAddress(r as Record<string, unknown>)),
  });
}

export async function POST(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") {
      return NextResponse.json({ error: "Sign in to save delivery addresses." }, { status: 401 });
    }

    const body = (await req.json()) as {
      label?: string;
      recipientName?: string;
      phone?: string;
      line1?: string;
      line2?: string;
      landmark?: string;
      gateName?: string;
      deliveryNote?: string;
      pinConfirmed?: boolean;
      city?: string;
      pincode?: string;
      lat?: number;
      lng?: number;
      isDefault?: boolean;
    };

    const line1 = (body.line1 || "").trim();
    const city = (body.city || "Bengaluru").trim();
    const pincode = (body.pincode || "").trim();

    if (!line1 || !pincode) {
      return NextResponse.json({ error: "Street address and pincode are required." }, { status: 400 });
    }

    const lat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 12.9784;
    const lng = Number.isFinite(Number(body.lng)) ? Number(body.lng) : 77.6408;

    const id = makeId("addr");
    if (body.isDefault) {
      await ctx.supabase.from("sb_addresses").update({ is_default: false }).eq("user_id", ctx.user.id);
    }
    const { data: existing } = await ctx.supabase
      .from("sb_addresses")
      .select("id")
      .eq("user_id", ctx.user.id);
    const shouldBeDefault = Boolean(body.isDefault) || !existing || existing.length === 0;

    const { data: inserted, error } = await ctx.supabase
      .from("sb_addresses")
      .insert({
        id,
        user_id: ctx.user.id,
        label: (body.label || "Home").trim(),
        recipient_name: (body.recipientName || ctx.user.name).trim(),
        phone: (body.phone || ctx.user.phone).trim(),
        line1,
        line2: (body.line2 || "").trim(),
        landmark: (body.landmark || "").trim(),
        gate_name: (body.gateName || "").trim(),
        delivery_note: (body.deliveryNote || "").trim(),
        pin_confirmed: Boolean(body.pinConfirmed),
        city,
        pincode,
        lat,
        lng,
        is_default: shouldBeDefault,
      })
      .select("*")
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ address: mapSbAddress(inserted as Record<string, unknown>) }, { status: 201 });
  } catch (err) {
    console.error("POST /api/addresses error:", err);
    return NextResponse.json({ error: "Failed to save address." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = (await req.json()) as { id?: string; isDefault?: boolean };
    if (!body.id) return NextResponse.json({ error: "Address ID required." }, { status: 400 });

    if (body.isDefault) {
      await ctx.supabase.from("sb_addresses").update({ is_default: false }).eq("user_id", ctx.user.id);
      await ctx.supabase
        .from("sb_addresses")
        .update({ is_default: true })
        .eq("id", body.id)
        .eq("user_id", ctx.user.id);
    }

    const { data } = await ctx.supabase
      .from("sb_addresses")
      .select("*")
      .eq("user_id", ctx.user.id)
      .order("is_default", { ascending: false });

    return NextResponse.json({
      addresses: (data || []).map((r) => mapSbAddress(r as Record<string, unknown>)),
    });
  } catch (err) {
    console.error("PATCH /api/addresses error:", err);
    return NextResponse.json({ error: "Failed to update address." }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const ctx = await getActiveSessionContext();
    if (ctx.mode !== "supabase") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Address id required." }, { status: 400 });

    await ctx.supabase.from("sb_addresses").delete().eq("id", id).eq("user_id", ctx.user.id);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    console.error("DELETE /api/addresses error:", err);
    return NextResponse.json({ error: "Failed to delete address." }, { status: 500 });
  }
}
