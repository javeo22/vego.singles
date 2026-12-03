import type { SupabaseClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import {
  collectrPriceProof,
  officialExchange,
  validateFeedDocument,
  type ClaimedStoreItem,
  type FeedDocument,
  type PreviousMatch,
} from "./collectr-automation";
import { CoverageError, getDocument } from "./provider-http";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export async function feedRelease(request = fetch) {
  const response = await request("https://tcgcsv.com/last-updated.txt", {
    headers: { "User-Agent": "VegoSingles/1.0 (daily price sync)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`TCGCSV release: HTTP ${response.status}`);
  const raw = (await response.text()).trim();
  const release = Date.parse(raw);
  if (
    !/^\d{4}-\d{2}-\d{2}T/.test(raw) ||
    !Number.isFinite(release) ||
    release > Date.now() + 3600000
  )
    throw new Error("Invalid TCGCSV release timestamp");
  return new Date(release).toISOString();
}

function releaseDocuments(
  db: SupabaseClient,
  release: string,
  request: typeof fetch,
) {
  const memory = new Map<string, FeedDocument>();
  return async (url: string): Promise<FeedDocument> => {
    const known = memory.get(url);
    if (known) return known;
    const stored = await db
      .from("daily_price_documents")
      .select("document")
      .eq("release_at", release)
      .eq("url", url)
      .maybeSingle();
    if (stored.error) throw new Error(stored.error.message);
    let doc = stored.data?.document as FeedDocument | undefined;
    if (!doc) {
      await wait(110);
      doc = await getDocument(url, request);
      doc.data = validateFeedDocument(url, doc.data);
      if (url.endsWith("/products"))
        doc.catalogHash = createHash("sha256")
          .update(JSON.stringify(doc.data.results))
          .digest("hex");
      const insert = await db
        .from("daily_price_documents")
        .insert({ release_at: release, url, document: doc });
      if (insert.error && insert.error.code !== "23505")
        throw new Error(insert.error.message);
    }
    if (memory.size >= 80) memory.delete(memory.keys().next().value!);
    memory.set(url, doc);
    return doc;
  };
}

type InventoryItem = ClaimedStoreItem & {
  identity: object;
  previous?: PreviousMatch;
};
export async function syncDailyPrices(
  db: SupabaseClient,
  apply = false,
  request = fetch,
) {
  const release = await feedRelease(request);
  const latest = await db
    .from("daily_price_releases")
    .select("release_at")
    .order("release_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw new Error(latest.error.message);
  if (latest.data && Date.parse(latest.data.release_at) >= Date.parse(release))
    return { release, skipped: true };
  const settings = await db
    .from("operation_settings")
    .select("fx_mode,policy")
    .single();
  if (settings.error) throw new Error(settings.error.message);
  // The database rechecks the stored rate when Hacienda is temporarily unavailable.
  const exchange =
    settings.data.fx_mode === "fixed"
      ? null
      : await officialExchange(request).catch(() => null);
  const items: InventoryItem[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page = await db.rpc("daily_price_inventory", {
      p_after: cursor,
      p_limit: 150,
    });
    if (page.error) throw new Error(page.error.message);
    const rows = page.data as InventoryItem[];
    items.push(...rows);
    if (rows.length < 150) break;
    cursor = rows[rows.length - 1].id;
  }
  const load = releaseDocuments(db, release, request);
  const results = [];
  for (const item of items.sort(
    (a, b) =>
      String(a.printing.game).localeCompare(b.printing.game) ||
      String(a.printing.set_name).localeCompare(b.printing.set_name),
  )) {
    let proof;
    try {
      proof =
        item.printing.language === "unknown"
          ? {
              reason:
                "Confirma el idioma de esta impresión antes de buscar su precio.",
            }
          : await collectrPriceProof(item, request, Date.now(), {
              load,
              previous: item.previous,
              maxAgeHours: settings.data.policy.maxAgeHours,
            });
    } catch (error) {
      if (!(error instanceof CoverageError)) throw error;
      proof = {
        reason:
          "No se encontró el producto en el catálogo. Verifica la impresión.",
      };
    }
    results.push({
      id: item.id,
      identity: item.identity,
      expected: item.expected,
      proof:
        "matched" in proof
          ? {
              product: proof.product,
              reference: proof.reference,
              catalogHash: proof.catalogHash,
              matched: true,
            }
          : { reason: proof.reason },
    });
  }
  // A provider release can roll over while a long inventory pass is running.
  if ((await feedRelease(request)) !== release)
    throw new Error("TCGCSV changed releases during the sync");
  const completed = await db.rpc("finish_daily_prices", {
    p_release: release,
    p_items: results,
    p_apply: apply,
    p_exchange: exchange,
  });
  if (completed.error) throw new Error(completed.error.message);
  return { release, listings: results.length };
}
