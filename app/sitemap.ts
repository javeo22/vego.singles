import type { MetadataRoute } from "next";
import { browsableGames } from "@/lib/catalog";
import { loadStorefront } from "@/lib/operations/load-storefront";
import { siteUrl } from "@/lib/storefront-seo";
import { gamePath, productPath } from "@/lib/storefront-urls";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { listings, unavailable } = await loadStorefront();
  if (unavailable) throw new Error("Public inventory unavailable for sitemap");

  const paths = [
    "/",
    ...browsableGames(listings).map(gamePath),
    ...listings.flatMap((item) => {
      const path = productPath(item);
      return path ? [path] : [];
    }),
  ];
  return paths.map((path) => ({ url: siteUrl(path) }));
}
