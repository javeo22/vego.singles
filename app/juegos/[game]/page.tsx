import { cache } from "react";
import { notFound } from "next/navigation";
import {
  browsableGames,
  formatPrice,
  languageLabel,
  stockQuantity,
  treatmentLabel,
  variantLabel,
  gameNames,
} from "@/lib/catalog";
import { loadStorefront } from "@/lib/operations/load-storefront";
import { storefrontMetadata } from "@/lib/storefront-seo";
import { gamePath, productPath } from "@/lib/storefront-urls";

type Props = { params: Promise<{ game: string }> };

const loadGame = cache(async (game: string) => {
  if (!Object.hasOwn(gameNames, game)) notFound();
  const { listings, unavailable } = await loadStorefront();
  if (unavailable)
    throw new Error("Public inventory unavailable for game page");
  const games = browsableGames(listings);
  if (!games.includes(game)) notFound();

  const products = listings.flatMap((item) => {
    const printing = item.card_printings;
    if (printing?.game !== game || stockQuantity(item) === 0) return [];
    const path = productPath(item);
    return path ? [{ item, printing, path }] : [];
  });
  const name = gameNames[game];
  return {
    products,
    title: `Cartas de ${name} en Costa Rica`,
    description: `Explorá el catálogo de ${name} de Vego Singles con precios en colones. Coordiná envío o retiro en Costa Rica por WhatsApp.`,
  };
});

export async function generateMetadata({ params }: Props) {
  const { game } = await params;
  const { title, description } = await loadGame(game);
  return storefrontMetadata({ path: gamePath(game), title, description });
}

export default async function GamePage({ params }: Props) {
  const { game } = await params;
  const { products, title, description } = await loadGame(game);

  return (
    <>
      <main className="wide storefront-page" id="main-content">
        <nav className="storefront-breadcrumb" aria-label="Ruta de navegación">
          <a href="/#catalogo">Catálogo</a>
        </nav>
        <h1>{title}</h1>
        <p>{description}</p>
        <ul className="game-products">
          {products.map(({ item, printing, path }) => (
            <li key={item.id}>
              <a href={path}>
                <strong>{printing.canonical_name}</strong>
                <span>
                  {[
                    printing.set_name,
                    printing.collector_number &&
                      `#${printing.collector_number}`,
                    languageLabel(printing.language),
                    variantLabel(item.condition),
                    variantLabel(item.finish),
                    treatmentLabel(item.treatment),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                <span>{formatPrice(item.approved_price_crc)}</span>
              </a>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
