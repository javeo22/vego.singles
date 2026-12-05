import type { Metadata } from "next";
import {
  gameNames,
  languageLabel,
  stockQuantity,
  treatmentLabel,
  variantLabel,
  type Listing,
} from "./catalog";

export const siteName = "Vego Singles";
export const siteOrigin = new URL(
  process.env.SITE_URL || "https://www.vego.singles",
).origin;

export function siteUrl(path: string) {
  return new URL(path, siteOrigin).href;
}

export function storefrontMetadata({
  path,
  title,
  description,
  image,
}: {
  path: string;
  title: string;
  description: string;
  image?: string;
}): Metadata {
  const brandedTitle = `${title} | ${siteName}`;
  return {
    title: { absolute: brandedTitle },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: "website",
      siteName,
      locale: "es_CR",
      url: path,
      title: brandedTitle,
      description,
      images: image ? [image] : undefined,
    },
  };
}

export function productSearchDetails(
  item: Listing,
  printing: NonNullable<Listing["card_printings"]>,
) {
  const game = gameNames[printing.game] || printing.game;
  const edition = [
    printing.set_name,
    printing.collector_number && `#${printing.collector_number}`,
  ]
    .filter(Boolean)
    .join(" ");
  const title = [printing.canonical_name, edition, game]
    .filter(Boolean)
    .join(" · ");
  const details = [
    languageLabel(printing.language),
    variantLabel(item.condition),
    variantLabel(item.finish),
    treatmentLabel(item.treatment),
  ]
    .filter(Boolean)
    .join(" · ");
  const type = item.kind === "sealed" ? "Producto sellado" : "Carta individual";
  const description = `${type} de ${game} en Costa Rica. ${[printing.canonical_name, edition, details].filter(Boolean).join(" · ")}. Consultá disponibilidad en Vego Singles.`;
  const image = publicImage(printing.stock_image_url);
  return { title, description, image, game };
}

function publicImage(source: string | null) {
  if (!source) return;
  try {
    const url = new URL(source, siteOrigin);
    if (["https:", "http:"].includes(url.protocol)) return url.href;
  } catch {
    return;
  }
}

export function productStructuredData(
  item: Listing,
  path: string,
  { description, image, game }: ReturnType<typeof productSearchDetails>,
) {
  const price = Number(item.approved_price_crc);
  const quantity = stockQuantity(item);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: item.card_printings?.canonical_name,
    description,
    sku: item.id,
    category: game,
    url: siteUrl(path),
    image,
    offers:
      Number.isFinite(price) && price > 0
        ? {
            "@type": "Offer",
            url: siteUrl(path),
            price,
            priceCurrency: "CRC",
            availability:
              quantity === null
                ? undefined
                : `https://schema.org/${quantity > 0 ? "InStock" : "OutOfStock"}`,
          }
        : undefined,
  };
}
