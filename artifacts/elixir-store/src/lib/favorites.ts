import type { SupabaseClient } from "@supabase/supabase-js";

export function parseFavoriteIds(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value.filter(
        (id): id is number => typeof id === "number" && Number.isSafeInteger(id),
      ),
    ),
  ];
}

export function visibleFavoriteIds(
  authLoading: boolean,
  userId: string | null,
  accountFavorites: { userId: string; ids: number[] } | null,
  guestFavorites: number[],
): number[] {
  if (authLoading) return [];
  if (!userId) return guestFavorites;
  return accountFavorites?.userId === userId ? accountFavorites.ids : [];
}

export async function loadFavoriteIds(
  client: SupabaseClient,
  userId: string,
): Promise<number[]> {
  const { data, error } = await client
    .from("favorites")
    .select("product_id")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (error) throw error;
  return parseFavoriteIds((data ?? []).map((row) => row.product_id));
}

export async function addFavorite(
  client: SupabaseClient,
  userId: string,
  productId: number,
): Promise<void> {
  const { error } = await client
    .from("favorites")
    .insert({ user_id: userId, product_id: productId });

  // A second tab may have added the same composite key. Treat that state as
  // success without granting UPDATE permission or changing the existing row.
  if (error && error.code !== "23505") throw error;
}

export async function removeFavorite(
  client: SupabaseClient,
  userId: string,
  productId: number,
): Promise<void> {
  const { error } = await client
    .from("favorites")
    .delete()
    .eq("user_id", userId)
    .eq("product_id", productId);

  if (error) throw error;
}
