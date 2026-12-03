import { z } from "zod";
import { getDocument } from "./provider-http";
import {
  sourceProductCandidates,
  sourceSetKey,
  sourceKey,
  comparisonPrices,
  type SourceProduct,
} from "./source-matching";
import { sameCollectorNumber } from "./imports";
import { collectrCardName } from "./collectr";

export const exchangeSource = "https://api.hacienda.go.cr/indicadores/tc/dolar";
const cache = new Map<
  string,
  { until: number; value: Promise<{ data: any; lastModified: string | null }> }
>();
async function document(
  url: string,
  request: typeof fetch,
): Promise<FeedDocument> {
  if (request !== fetch) return getDocument(url, request);
  const prior = cache.get(url);
  if (prior && prior.until > Date.now()) return prior.value;
  const value = getDocument(url, request).catch((error) => {
    cache.delete(url);
    throw error;
  });
  if (cache.size > 300) cache.clear();
  cache.set(url, { until: Date.now() + 5 * 60000, value });
  return value;
}
export async function officialExchange(
  request: typeof fetch = fetch,
  now = Date.now(),
) {
  const data = z
    .object({
      venta: z.object({
        fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        valor: z.number().min(1).max(10000),
      }),
    })
    .parse((await document(exchangeSource, request)).data);
  // Hacienda publishes a Costa Rica calendar date, not a retrieval timestamp.
  const observedAt = new Date(
    `${data.venta.fecha}T00:00:00-06:00`,
  ).toISOString();
  if (
    Date.parse(observedAt) > now + 3600000 ||
    now - Date.parse(observedAt) > 7 * 86400000
  )
    throw new Error("El cambio oficial no tiene una fecha vigente.");
  return { fx: data.venta.valor, observedAt, sourceUrl: exchangeSource };
}
const groupsSchema = z.object({
  results: z.array(z.object({ groupId: z.number(), name: z.string() })),
});
const productsSchema = z.object({
  results: z.array(
    z.object({
      productId: z.number(),
      name: z.string(),
      categoryId: z.number().optional(),
      groupId: z.number().optional(),
      imageUrl: z.string().optional(),
      extendedData: z
        .array(z.object({ name: z.string(), value: z.string() }))
        .optional(),
    }),
  ),
});
const pricesSchema = z.object({
  lastUpdated: z.string().optional(),
  results: z.array(
    z.object({
      productId: z.number(),
      subTypeName: z.string(),
      marketPrice: z.number().nullable(),
    }),
  ),
});
// Checkpoint only validated feed contents so a malformed response can be retried.
export function validateFeedDocument(url: string, data: unknown) {
  if (url.endsWith("/products")) return productsSchema.parse(data);
  if (url.endsWith("/prices")) return pricesSchema.parse(data);
  if (url.endsWith("/groups")) return groupsSchema.parse(data);
  return data;
}
const categories: Record<string, number> = {
  magic: 1,
  pokemon: 3,
  lorcana: 71,
  "one-piece": 68,
  "star-wars": 79,
};
export type ClaimedStoreItem = {
  id: string;
  lease_token: string;
  savedPrice?: import("./saved-price").SavedPrice | null;
  expected: Record<string, unknown>;
  trustedCollectr: boolean;
  printing: Record<string, any>;
  listing: Record<string, any>;
};
export type FeedDocument = {
  data: any;
  lastModified: string | null;
  catalogHash?: string;
};
export type PreviousMatch = {
  product?: {
    productId: number;
    groupId: number;
    categoryId: number;
    number: string;
  };
  catalogHash?: string;
  reference?: { catalogBridge?: unknown };
};
export async function collectrPriceProof(
  item: ClaimedStoreItem,
  request: typeof fetch = fetch,
  now = Date.now(),
  options: {
    load?: (url: string, request: typeof fetch) => Promise<FeedDocument>;
    previous?: PreviousMatch;
    maxAgeHours?: number;
  } = {},
) {
  const { load = document, previous, maxAgeHours = 72 } = options;
  const { printing: c, listing: l } = item;
  const base = { expected: item.expected };
  if (!item.trustedCollectr && !c.identity_verified)
    return {
      ...base,
      reason: "Esta carta no viene de Collectr y necesita completar su ficha.",
    };
  const japaneseAlternateArt =
    c.game === "magic" &&
    ["ja", "japanese"].includes(c.language.toLowerCase()) &&
    /\bJP Alternate Art\b/i.test(
      c.metadata?.original_data?.["Product Name"] || "",
    );
  if (
    !["unknown", "en", "english"].includes(c.language.toLowerCase()) &&
    !japaneseAlternateArt
  )
    return {
      ...base,
      reason: ["ja", "japanese"].includes(c.language.toLowerCase())
        ? "Busca una referencia del mismo idioma (japonés) para esta impresión."
        : "Busca una referencia del mismo idioma para esta impresión.",
    };
  const eligibleConditions =
    c.kind === "sealed"
      ? ["Sealed Product", "sealed_product"]
      : ["Near Mint", "near_mint"];
  if (!eligibleConditions.includes(l.condition))
    return { ...base, reason: "Necesita un precio de esta condición." };
  const category = categories[c.game];
  if (!category)
    return { ...base, reason: "No hay una fuente automática para este juego." };
  const groups = groupsSchema.parse(
    (await load(`https://tcgcsv.com/tcgplayer/${category}/groups`, request))
      .data,
  ).results;
  const sourceSet =
    c.game === "magic" &&
    sourceKey(c.set_name) === "mystery booster 2" &&
    c.treatment === "playtest"
      ? "Mystery Booster 2 Playtest Cards"
      : c.set_name;
  const matches = groups.filter(
    (group) =>
      sourceSetKey(c.game, group.name) === sourceSetKey(c.game, sourceSet),
  );
  if (matches.length !== 1)
    return {
      ...base,
      reason: "No encontramos un set único. El precio actual se conserva.",
    };
  const group = matches[0];
  const productFile = await load(
    `https://tcgcsv.com/tcgplayer/${category}/${group.groupId}/products`,
    request,
  );
  const products = productsSchema.parse(productFile.data).results;
  // Secret Lair foil selection also depends on which variants have prices.
  const remembered =
    previous?.product &&
    productFile.catalogHash &&
    previous.catalogHash === productFile.catalogHash &&
    previous.product.categoryId === category &&
    previous.product.groupId === group.groupId &&
    !previous.reference?.catalogBridge &&
    sourceSetKey(c.game, c.set_name) !== "secret lair drop"
      ? products.find((p) => p.productId === previous.product!.productId)
      : undefined;
  const exactCandidates =
    remembered && previous?.product
      ? [
          {
            product: remembered,
            number: previous.product.number,
            exact: true,
            exactName: true,
          },
        ]
      : sourceProductCandidates(
          {
            game: c.game,
            canonical_name: c.canonical_name,
            collector_number: c.collector_number,
            treatment: c.treatment,
            kind: c.kind,
            sourceName:
              c.metadata?.original_data?.["Product Name"] || c.canonical_name,
          },
          products,
          category,
          group.groupId,
        ).filter((candidate) => candidate.exact);
  const fullNameMatches = exactCandidates.filter(
    (candidate) => candidate.exactName,
  );
  let candidates = fullNameMatches.length ? fullNameMatches : exactCandidates;
  let catalogBridge: Record<string, unknown> | null = null;
  // Scryfall bridges reskinned names and TCGPlayer rows missing a number.
  // It must confirm the same set, number, English name and exact product ID.
  if (
    !candidates.length &&
    c.game === "magic" &&
    ["en", "english"].includes(c.language.toLowerCase()) &&
    c.collector_number
  ) {
    const sets = z
      .object({
        data: z.array(z.object({ code: z.string(), name: z.string() })),
      })
      .parse((await load("https://api.scryfall.com/sets", request)).data).data;
    const matchingSets = sets.filter(
      (set) =>
        sourceSetKey("magic", set.name) === sourceSetKey("magic", c.set_name),
    );
    if (matchingSets.length === 1) {
      const bridgeUrl = `https://api.scryfall.com/cards/${matchingSets[0].code}/${encodeURIComponent(c.collector_number)}/en`;
      const card = z
        .object({
          name: z.string(),
          set_name: z.string(),
          collector_number: z.string(),
          lang: z.string(),
          tcgplayer_id: z.number().nullable().optional(),
          flavor_name: z.string().optional(),
        })
        .parse((await load(bridgeUrl, request)).data);
      const names = [
        card.name,
        card.flavor_name,
        card.flavor_name && `${card.flavor_name} - ${card.name}`,
      ]
        .filter(Boolean)
        .map((name) => sourceKey(name!));
      const matchesIdentity =
        card.lang === "en" &&
        sameCollectorNumber(card.collector_number, c.collector_number) &&
        sourceSetKey("magic", card.set_name) ===
          sourceSetKey("magic", c.set_name) &&
        names.includes(sourceKey(c.canonical_name));
      const exactProduct = matchesIdentity
        ? products.filter(
            (product) =>
              product.productId === card.tcgplayer_id &&
              (product.categoryId === undefined ||
                product.categoryId === category) &&
              (product.groupId === undefined ||
                product.groupId === group.groupId),
          )
        : [];
      if (exactProduct.length === 1) {
        candidates = [
          {
            product: exactProduct[0],
            number: c.collector_number,
            exact: true,
            exactName: false,
          },
        ];
        catalogBridge = {
          sourceUrl: bridgeUrl,
          name: card.name,
          set: card.set_name,
          number: card.collector_number,
          language: card.lang,
          tcgplayerId: card.tcgplayer_id,
          checkedAt: new Date(now).toISOString(),
        };
      }
    }
  }
  if (candidates.length !== 1)
    return {
      ...base,
      reason:
        candidates.length > 1
          ? "Hay varias impresiones posibles; elige la variante exacta."
          : "El nombre, número o edición no coincide con un producto único.",
    };
  let product = candidates[0].product as SourceProduct & {
    imageUrl?: string;
  };
  if (japaneseAlternateArt && !/\bJP Alternate Art\b/i.test(product.name))
    return { ...base, reason: "La referencia no confirma el arte japonés." };
  const doc = await load(
    `https://tcgcsv.com/tcgplayer/${category}/${group.groupId}/prices`,
    request,
  );
  const prices = pricesSchema.parse(doc.data);
  const rawDate = prices.lastUpdated || doc.lastModified;
  const updated =
    rawDate && Number.isFinite(Date.parse(rawDate))
      ? new Date(rawDate).toISOString()
      : null;
  if (
    !updated ||
    now - Date.parse(updated) > maxAgeHours * 3600000 ||
    Date.parse(updated) > now + 3600000
  )
    return {
      ...base,
      reason:
        "La fuente no ofrece un precio vigente. Conservamos el precio actual.",
    };
  let references = comparisonPrices(
    product.productId,
    c.kind === "sealed" ? "Non-foil" : l.finish,
    prices.results,
    updated,
    new Date(now).toISOString(),
  );
  // Secret Lair sometimes splits its sole foil variant into a separate
  // Rainbow Foil product. Generic Collectr Foil can map only when that same
  // name and collector number have exactly one priced foil product.
  const sourceName =
    c.metadata?.original_data?.["Product Name"] || c.canonical_name;
  if (
    !references.length &&
    c.game === "magic" &&
    sourceSetKey("magic", c.set_name) === "secret lair drop" &&
    c.treatment === "standard" &&
    l.finish.toLowerCase() === "foil" &&
    collectrCardName(sourceName).treatment === "standard"
  ) {
    const foilProducts = sourceProductCandidates(
      {
        game: c.game,
        canonical_name: c.canonical_name,
        collector_number: c.collector_number,
        treatment: c.treatment,
        kind: c.kind,
        sourceName,
      },
      products as SourceProduct[],
      category,
      group.groupId,
    )
      .filter(
        (candidate) =>
          sourceKey(collectrCardName(candidate.product.name).name) ===
          sourceKey(c.canonical_name),
      )
      .flatMap((candidate) =>
        comparisonPrices(
          candidate.product.productId,
          l.finish,
          prices.results,
          updated,
          new Date(now).toISOString(),
        ).map((reference) => ({ candidate, reference })),
      );
    if (
      foilProducts.length === 1 &&
      ["standard", "rainbow foil"].includes(
        collectrCardName(foilProducts[0].candidate.product.name).treatment,
      )
    ) {
      product = foilProducts[0].candidate.product;
      references = [foilProducts[0].reference];
    }
  }
  if (references.length !== 1)
    return {
      ...base,
      reason: "No hay un precio positivo único para este acabado.",
    };
  if (
    c.tcgplayer_product_id &&
    String(product.productId) !== String(c.tcgplayer_product_id)
  )
    return {
      ...base,
      reason:
        "El producto encontrado difiere del vínculo guardado. Verifica la impresión.",
    };
  const image =
    product.imageUrl &&
    /^https:\/\/(?:[a-z0-9-]+\.)*tcgplayer\.com\//.test(product.imageUrl)
      ? product.imageUrl
      : null;
  return {
    ...base,
    matched: true,
    ...(productFile.catalogHash
      ? { catalogHash: productFile.catalogHash }
      : {}),
    product: {
      productId: product.productId,
      name: product.name,
      categoryId: category,
      groupId: group.groupId,
      number: candidates[0].number,
      imageUrl: image,
    },
    reference: {
      ...references[0],
      ...(c.kind === "sealed"
        ? { finish: l.finish, sourceSubtype: "Normal", sealedProduct: true }
        : {}),
      ...(japaneseAlternateArt ? { sourceLanguage: "ja" } : {}),
      ...(catalogBridge ? { catalogBridge } : {}),
    },
  };
}
