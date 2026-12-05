import { type Listing } from "./catalog";

const uuid = "[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}";
const listingIdPattern = new RegExp(`^${uuid}$`, "i");
const productSlugPattern = new RegExp(`^(?:[a-z0-9]+-)+(${uuid})$`, "i");

export function gamePath(game: string) {
  return `/juegos/${game}`;
}

export function productPath(item: Listing) {
  const name = item.card_printings?.canonical_name?.trim();
  if (item.sample || !name || !listingIdPattern.test(item.id)) return null;

  const slug = name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{Mark}/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 80)
    .replace(/^-|-$/g, "");
  return `/productos/${slug || "producto"}-${item.id.toLowerCase()}`;
}

export function productIdFromSlug(slug: string) {
  return productSlugPattern.exec(slug)?.[1].toLowerCase();
}
