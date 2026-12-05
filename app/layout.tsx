import "@fontsource-variable/inter";
import "./globals.css";
import "./pricing.css";
import "./store-update.css";
import "./storefront-search.css";
import ShopProvider from "@/components/shop-provider";
import SiteHeader from "@/components/site-header";
import SiteFooter from "@/components/site-footer";
import CartPanel from "@/components/cart-panel";
import type { Metadata } from "next";
import { siteName, siteOrigin } from "@/lib/storefront-seo";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: { default: siteName, template: `%s | ${siteName}` },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es-CR">
      <body>
        <ShopProvider>
          <a href="#main-content" className="skip-link">
            Ir al contenido
          </a>
          <SiteHeader />
          {children}
          <SiteFooter />
          <CartPanel />
        </ShopProvider>
      </body>
    </html>
  );
}
