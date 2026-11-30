import { NextResponse } from "next/server";
import { makeId } from "@/lib/server-helpers";
import { getActiveSessionContext } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      eventType?: "zero_result_search" | "checkout_failure" | "late_delivery";
      neighborhood?: string;
      restaurantId?: string;
      queryText?: string;
      errorMessage?: string;
      meta?: Record<string, unknown>;
    };

    if (
      !body.eventType ||
      !["zero_result_search", "checkout_failure", "late_delivery"].includes(body.eventType)
    ) {
      return NextResponse.json({ error: "Invalid analytics eventType." }, { status: 400 });
    }

    const ctx = await getActiveSessionContext();
    const supabase = ctx.mode === "supabase" ? ctx.supabase : await createSupabaseServerClient();
    if (!supabase) return NextResponse.json({ ok: false });

    await supabase.from("sb_analytics_events").insert({
      id: makeId("ana"),
      event_type: body.eventType,
      user_id: ctx.mode === "supabase" ? ctx.user.id : null,
      neighborhood: (body.neighborhood || "").trim().slice(0, 80),
      restaurant_id: body.restaurantId || null,
      query_text: (body.queryText || "").trim().slice(0, 120),
      error_message: (body.errorMessage || "").trim().slice(0, 200),
      meta_json: body.meta || {},
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false });
  }
}
