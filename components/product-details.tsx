"use client";

import { ShoppingCart, X } from "@phosphor-icons/react";
import {
  formatPrice,
  stockQuantity,
  treatmentLabel,
  variantLabel,
  languageLabel,
  gameNames,
  type Listing,
} from "@/lib/catalog";
import { facetValues, facetLabel, specificFacets } from "@/lib/catalog-filters";
import { productPath } from "@/lib/storefront-urls";
import ProductArt from "./product-art";
import { useShop } from "./shop-provider";

export default function ProductDetails({
  item,
  onClose,
}: {
  item: Listing;
  onClose?: () => void;
}) {
  const { add, cartLoading, setCartOpen } = useShop();
  const Heading = onClose ? "h2" : "h1";
  const printing = item.card_printings;
  const game = printing?.game || "";
  const treatment = treatmentLabel(item.treatment);
  const quantity = stockQuantity(item);
  const path = onClose ? productPath(item) : null;

  return (
    <div className="product-detail">
      {onClose && (
        <button
          className="icon-button detail-close"
          aria-label="Cerrar detalles de la carta"
          onClick={onClose}
        >
          <X size={23} />
        </button>
      )}
      <div className="detail-art">
        <ProductArt item={item} detail />
      </div>
      <div className="detail-info">
        <span className="eyebrow">{gameNames[game] || game}</span>
        <Heading id="product-detail-title">{printing?.canonical_name}</Heading>
        <p className="muted">{printing?.set_name}</p>
        <dl className="variant-details">
          {printing?.collector_number && (
            <div>
              <dt>Número de colección</dt>
              <dd>{printing.collector_number}</dd>
            </div>
          )}
          <div>
            <dt>Condición</dt>
            <dd>{variantLabel(item.condition)}</dd>
          </div>
          <div>
            <dt>Idioma</dt>
            <dd>{languageLabel(printing?.language)}</dd>
          </div>
          {item.finish && (
            <div>
              <dt>Acabado</dt>
              <dd>{variantLabel(item.finish)}</dd>
            </div>
          )}
          {specificFacets(game, item.kind || "single").map(([field, label]) => (
            <div key={field}>
              <dt>{label}</dt>
              <dd>
                {facetValues(item, field)
                  .filter((value) => value !== "multicolor")
                  .map((value) => facetLabel(field, value, game))
                  .join(" · ") || "Por confirmar"}
              </dd>
            </div>
          ))}
          {treatment && (
            <div>
              <dt>Edición</dt>
              <dd>{treatment}</dd>
            </div>
          )}
        </dl>
        {!onClose && (
          <p className="muted">
            {quantity === 0
              ? "Agotado"
              : quantity === null
                ? "Disponibilidad por confirmar"
                : "Disponible"}
          </p>
        )}
        <strong className="detail-price">
          {formatPrice(item.approved_price_crc)}
        </strong>
        <button
          className="button"
          disabled={quantity === 0 || (!onClose && cartLoading)}
          onClick={() => {
            add(item);
            if (quantity === null) setCartOpen(true);
            onClose?.();
          }}
        >
          <ShoppingCart size={20} />
          {quantity === 0
            ? "Agotado"
            : quantity === null
              ? "Consultar"
              : "Agregar"}
        </button>
        {path && (
          <a className="product-page-link" href={path}>
            Abrir página del producto
          </a>
        )}
        <p className="small-note">
          {item.sample
            ? "Precio de referencia. Confirma disponibilidad."
            : "Agregar al carrito no reserva esta carta."}
        </p>
      </div>
    </div>
  );
}
