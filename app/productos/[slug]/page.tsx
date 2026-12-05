import { cache } from "react";
import { notFound, permanentRedirect } from "next/navigation";
import ProductDetails from "@/components/product-details";
import StructuredData from "@/components/structured-data";
import { gameNames, stockQuantity } from "@/lib/catalog";
import { readCartInventory } from "@/lib/operations/storefront";
import {
  productSearchDetails,
  productStructuredData,
  storefrontMetadata,
} from "@/lib/storefront-seo";
import {
  gamePath,
  productIdFromSlug,
  productPath,
} from "@/lib/storefront-urls";
import { createClient } from "@/lib/supabase/server";

type Props = { params: Promise<{ slug: string }> };

const loadProduct = cache(async (slug: string) => {
  const id = productIdFromSlug(slug);
  if (!id) notFound();
  const [item] = await readCartInventory(await createClient(), [id]);
  if (!item?.card_printings) notFound();
  const path = productPath(item);
  if (!path) notFound();
  if (path !== `/productos/${slug}`) permanentRedirect(path);
  return { item, printing: item.card_printings, path };
});

export async function generateMetadata({ params }: Props) {
  const { item, printing, path } = await loadProduct((await params).slug);
  return storefrontMetadata({ path, ...productSearchDetails(item, printing) });
}

export default async function ProductPage({ params }: Props) {
  const { item, printing, path } = await loadProduct((await params).slug);
  const details = productSearchDetails(item, printing);
  const game = printing.game;
  const hasGamePage =
    Object.hasOwn(gameNames, game) && stockQuantity(item) !== 0;

  return (
    <>
      <main className="wide storefront-page product-page" id="main-content">
        <nav className="storefront-breadcrumb" aria-label="Ruta de navegación">
          <a href="/#catalogo">Catálogo</a>
          {hasGamePage && <a href={gamePath(game)}>{details.game}</a>}
        </nav>
        <ProductDetails item={item} />
        <StructuredData data={productStructuredData(item, path, details)} />
      </main>
    </>
  );
}
