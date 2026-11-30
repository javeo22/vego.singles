"use client";
import {
  MagnifyingGlass,
  ShoppingCart,
  ArrowLeft,
} from "@phosphor-icons/react";
import { usePathname, useRouter } from "next/navigation";
import { gameNames } from "@/lib/catalog";
import { useShop } from "./shop-provider";

export function Brand() {
  return (
    <a className="brand" href="/" aria-label="Vego Singles — Inicio">
      vego<span>.</span>singles
    </a>
  );
}
export default function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    query,
    setQuery,
    game,
    setGame,
    kind,
    filters,
    setKind,
    cart,
    cartLoading,
    setCartOpen,
    updateFilters,
  } = useShop();
  if (pathname.startsWith("/admin")) return null;
  const navigateFilter = (value: string, type: "game" | "kind") => {
    if (type === "game") setGame(value);
    else setKind(value);
    if (pathname !== "/") router.push("/#catalogo");
    else
      document
        .getElementById("catalogo")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  return (
    <>
      <div className="announcement">
        <div className="wide">
          <span>Singles y sellados · Costa Rica</span>
          <span>
            Precios en <b>CRC (₡)</b>
          </span>
        </div>
      </div>
      <header className="site-header">
        <div className="header-main wide">
          <Brand />
          <form
            className="searchbox"
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              if (pathname !== "/") router.push("/#catalogo");
              else
                document
                  .getElementById("catalogo")
                  ?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <MagnifyingGlass size={23} weight="light" aria-hidden="true" />
            <input
              aria-label="Buscar carta, producto o set…"
              placeholder="Buscar carta, producto o set…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                className="clear-search"
                onClick={() => setQuery("")}
              >
                Limpiar
              </button>
            )}
          </form>
          <div className="header-actions">
            {(() => {
              const cartCount = cart.reduce((n, line) => n + line.count, 0);
              return (
                <button
                  className={`cart-trigger${!cartLoading && cartCount > 0 ? " has-items" : ""}`}
                  onClick={() => setCartOpen(true)}
                >
                  <ShoppingCart size={22} weight="regular" aria-hidden="true" />
                  <span>
                    Carrito{" "}
                    <span className="cart-count">
                      ({cartLoading ? "…" : cartCount})
                    </span>
                  </span>
                </button>
              );
            })()}
          </div>
        </div>
        <nav className="category-nav wide" aria-label="Categorías">
          <div className="game-links">
            <button
              aria-pressed={
                pathname === "/" &&
                !query &&
                game === "all" &&
                kind === "all" &&
                !filters.all &&
                !filters.set &&
                !filters.language &&
                !filters.finish
              }
              onClick={() => {
                updateFilters({
                  query: "",
                  game: "all",
                  kind: "all",
                  set: "",
                  language: "",
                  finish: "",
                  all: false,
                });
                if (pathname !== "/") router.push("/");
                else {
                  const url = new URL(window.location.href);
                  url.hash = "";
                  window.history.replaceState(window.history.state, "", url);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }
              }}
            >
              Inicio
            </button>
            {Object.entries(gameNames).map(([key, name]) => (
              <button
                key={key}
                aria-pressed={game === key}
                className={game === key ? "active" : ""}
                onClick={() =>
                  navigateFilter(game === key ? "all" : key, "game")
                }
              >
                {name}
              </button>
            ))}
          </div>
          <div className="format-links">
            <button
              aria-pressed={kind === "single"}
              onClick={() =>
                navigateFilter(kind === "single" ? "all" : "single", "kind")
              }
            >
              Singles
            </button>
            <button
              aria-pressed={kind === "sealed"}
              onClick={() =>
                navigateFilter(kind === "sealed" ? "all" : "sealed", "kind")
              }
            >
              Sellados
            </button>
          </div>
        </nav>
      </header>
      {pathname === "/login" && (
        <div className="wide login-breadcrumb">
          <a href="/">
            <ArrowLeft size={16} /> Volver al catálogo
          </a>
        </div>
      )}
    </>
  );
}
