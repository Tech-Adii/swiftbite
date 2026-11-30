import { notFound } from "next/navigation";
import { LiveOrderTracker } from "@/components/customer/LiveOrderTracker";
import { getActiveSessionContext, getFullSupabaseOrder } from "@/lib/supabase/helpers";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const ctx = await getActiveSessionContext();
  if (ctx.mode !== "supabase") notFound();

  const order = await getFullSupabaseOrder(ctx.supabase, id);
  if (!order) notFound();

  return <LiveOrderTracker initialOrder={order} />;
}
