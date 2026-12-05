import { createClient } from "@/lib/supabase/server";
import { readStorefront } from "./storefront";

export async function loadStorefront() {
  try {
    return await readStorefront(await createClient());
  } catch {
    return { listings: [], unavailable: true };
  }
}
