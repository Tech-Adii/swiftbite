import { notFound } from "next/navigation";
import { DishDetailView } from "@/components/customer/DishDetailView";
import { mapSbMenuItem, mapSbRestaurant } from "@/lib/supabase/helpers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DishPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createSupabaseServerClient();
  if (!supabase) notFound();

  const { data: itemRow } = await supabase
    .from("sb_menu_items")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!itemRow) notFound();
  const dish = mapSbMenuItem(itemRow as Record<string, unknown>);

  const [{ data: restRow }, { data: openRestRows }] = await Promise.all([
    supabase.from("sb_restaurants").select("*").eq("id", dish.restaurantId).maybeSingle(),
    supabase.from("sb_restaurants").select("*").eq("status", "approved").eq("is_open", true),
  ]);

  if (!restRow) notFound();
  const restaurant = mapSbRestaurant(restRow as Record<string, unknown>);
  const comparableKitchens = !restaurant.isOpen
    ? (openRestRows || [])
        .map((r) => mapSbRestaurant(r as Record<string, unknown>))
        .filter(
          (r) =>
            r.id !== restaurant.id &&
            r.cuisines.some((c) => restaurant.cuisines.includes(c))
        )
        .slice(0, 3)
    : [];

  return (
    <DishDetailView
      dish={dish}
      restaurant={restaurant}
      comparableKitchens={comparableKitchens}
    />
  );
}
