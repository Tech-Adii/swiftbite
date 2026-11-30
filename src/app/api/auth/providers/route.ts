import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    return NextResponse.json({ email: false, google: false, configured: false });
  }

  try {
    const res = await fetch(`${url}/auth/v1/settings`, {
      headers: { apikey: key },
      cache: "no-store",
    });
    if (!res.ok) {
      return NextResponse.json({ email: true, google: false, configured: true });
    }
    const data = (await res.json()) as { external?: Record<string, boolean> };
    return NextResponse.json({
      configured: true,
      email: Boolean(data.external?.email ?? true),
      google: Boolean(data.external?.google ?? false),
    });
  } catch {
    return NextResponse.json({ email: true, google: false, configured: true });
  }
}
