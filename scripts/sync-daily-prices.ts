import { createClient } from "@supabase/supabase-js";
import { syncDailyPrices } from "../lib/operations/daily-price-sync";
async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error(
      "Configure NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for the price sync.",
    );
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  for (let attempt = 1; ; attempt++) {
    try {
      console.log(
        await syncDailyPrices(db, process.env.DAILY_PRICE_APPLY === "true"),
      );
      return;
    } catch (error) {
      if (attempt === 3) throw error;
      console.warn(
        "Price sync interrupted. Retrying from saved feed documents.",
      );
      await new Promise((resolve) => setTimeout(resolve, attempt * 30000));
    }
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
