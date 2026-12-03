import type { SupabaseClient } from "@supabase/supabase-js";
import type { MarketReference } from "./price-verification";

export type SavedPrice = {
  expected: Record<string, unknown>;
  matched?: boolean;
  reason?: string;
  reference?: MarketReference;
  product?: { productId: number };
};
export async function savedPrice(
  db: SupabaseClient,
  listingId: string,
): Promise<SavedPrice | null> {
  const { data, error } = await db.rpc("latest_daily_price", {
    p_listing: listingId,
  });
  if (error?.code === "PGRST202" || error?.code === "42883") return null;
  if (error) throw new Error(error.message);
  return data;
}
