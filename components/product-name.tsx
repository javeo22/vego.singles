"use client";

import type { Listing } from "@/lib/catalog";
import { productPath } from "@/lib/storefront-urls";
import { useShop } from "./shop-provider";

export default function ProductName({
  item,
  className,
}: {
  item: Listing;
  className: string;
}) {
  const { openProduct } = useShop();
  const name = item.card_printings?.canonical_name;
  const path = productPath(item);
  if (!path) {
    return (
      <button className={className} onClick={() => openProduct(item.id)}>
        {name}
      </button>
    );
  }
  return (
    <a
      className={className}
      href={path}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
          return;
        event.preventDefault();
        openProduct(item.id);
      }}
    >
      {name}
    </a>
  );
}
