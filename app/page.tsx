import { browsableGames, gameNames } from "@/lib/catalog";
import Catalog from "@/components/catalog";
import HomeShowcase from "@/components/home-showcase";
import { loadStorefront } from "@/lib/operations/load-storefront";
import StructuredData from "@/components/structured-data";
import { siteName, siteUrl, storefrontMetadata } from "@/lib/storefront-seo";
import { gamePath } from "@/lib/storefront-urls";

export const dynamic = "force-dynamic";
export const metadata = {
  ...storefrontMetadata({
    path: "/",
    title: "Cartas Pokémon, Magic y más en Costa Rica",
    description:
      "Comprá cartas individuales y productos sellados de Pokémon, Magic: The Gathering y más. Precios en colones, con envío o retiro en Costa Rica.",
  }),
  verification: { google: "CXNn5R08MKvLafSBr7mfMKUbQ7MRyyQ1qz1xnPmklG8" },
};

export default async function Home() {
  const { listings, unavailable } = await loadStorefront();
  const games = browsableGames(listings);
  return (
    <>
      <main id="main-content">
        <StructuredData
          data={{
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: siteName,
            url: siteUrl("/"),
            inLanguage: "es-CR",
          }}
        />
        <div className="wide storefront-intro">
          <h1>Cartas coleccionables en Costa Rica</h1>
          <p>Singles y productos sellados con precios en colones.</p>
        </div>
        <HomeShowcase initial={listings} />
        <Catalog initial={listings} unavailable={unavailable} />
        {games.length > 0 && (
          <section
            className="wide catalog-game-links"
            aria-labelledby="browse-games-title"
          >
            <h2 id="browse-games-title">Catálogos por juego</h2>
            <ul>
              {games.map((game) => (
                <li key={game}>
                  <a href={gamePath(game)}>{gameNames[game]}</a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}
