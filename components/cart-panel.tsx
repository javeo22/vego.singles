"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CheckCircle,
  Minus,
  Plus,
  ShoppingCart,
  Trash,
  X,
} from "@phosphor-icons/react";
import {
  formatPrice,
  variantLabel,
  languageLabel,
  stockQuantity,
  cartLimit,
} from "@/lib/catalog";
import ProductArt from "./product-art";
import { useShop } from "./shop-provider";
import {
  deliveryMessage,
  fulfillmentLabel,
  fulfillmentMethods,
  whatsappUrl,
  type FulfillmentMethod,
} from "@/lib/fulfillment";

export default function CartPanel() {
  const {
    cart,
    cartLoading,
    cartOpen,
    setCartOpen,
    changeCount,
    toast,
    dismissToast,
    fulfillment,
    setFulfillment,
  } = useShop();
  const dialog = useRef<HTMLDialogElement>(null);
  const [settings, setSettings] = useState<{
    deliveryFeeCrc: number | null;
    requestsEnabled: boolean;
  }>({ deliveryFeeCrc: null, requestsEnabled: false });
  const [busy, setBusy] = useState(false),
    [requestError, setRequestError] = useState("");
  const pending = useRef(false),
    intent = useRef<{ key: string; json: string } | null>(null);
  useEffect(() => {
    fetch("/api/store-settings")
      .then((r) => r.json())
      .then(setSettings)
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (cartOpen && !dialog.current?.open) dialog.current?.showModal();
    else if (!cartOpen && dialog.current?.open) dialog.current?.close();
    if (cartOpen) {
      const overflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = overflow;
      };
    }
  }, [cartOpen]);
  const subtotal = cart.reduce(
    (n, line) => n + line.item.approved_price_crc * line.count,
    0,
  );
  const samples = cart.some((line) => line.item.sample);
  const unconfirmed = cart.some((line) => stockQuantity(line.item) === null);
  const directCheckout = () => {
    const lines = cart.map(
      ({ item, count }) =>
        `${count}x ${item.card_printings?.canonical_name} · ${item.card_printings?.set_name || ""} · ${item.card_printings?.collector_number || ""} · ${languageLabel(item.card_printings?.language)} · ${variantLabel(item.condition)} · ${variantLabel(item.finish)}${item.treatment && item.treatment !== "standard" ? ` · ${variantLabel(item.treatment)}` : ""} — ${formatPrice(item.approved_price_crc * count)}${item.sample ? " (referencia; confirmar precio y disponibilidad)" : stockQuantity(item) === null ? " (disponibilidad por confirmar)" : ""}`,
    );
    const text = `Hola, quiero consultar disponibilidad:\n\n${lines.join("\n")}\n\n${samples ? "Precios de referencia" : "Subtotal de cartas"}: ${formatPrice(subtotal)}\n${deliveryMessage(fulfillment)}\n\nEntiendo que agregar al carrito no reserva las cartas. Por favor, confirmar disponibilidad y precio final.`;
    window.open(whatsappUrl(text), "_blank", "noopener,noreferrer");
  };
  const checkout = async () => {
    if (pending.current) return;
    const validIds = cart.every((l) => /^[0-9a-f-]{36}$/i.test(l.item.id));
    if (samples || !settings.requestsEnabled || !validIds) {
      directCheckout();
      return;
    }
    const payload = {
      items: cart.map((l) => ({ id: l.item.id, quantity: l.count })),
      fulfillment,
      note: "",
    };
    const json = JSON.stringify(payload);
    if (intent.current?.json !== json)
      intent.current = { key: crypto.randomUUID(), json };
    const popup = window.open("about:blank", "_blank");
    if (popup) popup.opener = null;
    pending.current = true;
    setBusy(true);
    setRequestError("");
    try {
      const response = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, key: intent.current!.key }),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "No se pudo registrar la consulta");
      const lines = result.items.map(
        (l: {
          quantity: number;
          price: number;
          variant: {
            name: string;
            set: string;
            number: string;
            language: string;
            condition: string;
            finish: string;
            treatment?: string;
          };
        }) =>
          `${l.quantity}x ${l.variant.name} · ${l.variant.set} · ${l.variant.number} · ${languageLabel(l.variant.language)} · ${variantLabel(l.variant.condition)} · ${variantLabel(l.variant.finish)}${l.variant.treatment && l.variant.treatment !== "standard" ? ` · ${variantLabel(l.variant.treatment)}` : ""} — ${formatPrice(l.price * l.quantity)}`,
      );
      const pendingDelivery = result.deliveryPending === true;
      const text = `Hola, consulta ${result.number}:\n\n${lines.join("\n")}\n\nSubtotal: ${formatPrice(result.subtotal)}\n${deliveryMessage(fulfillment, { pending: pendingDelivery, amountCrc: result.delivery })}\n${pendingDelivery ? "Total sin envío" : "Total"}: ${formatPrice(result.total)}\n\nPor favor confirmar disponibilidad. Esta consulta no reserva las cartas.`;
      const url = whatsappUrl(text);
      if (popup) popup.location.replace(url);
      else window.location.assign(url);
    } catch (e) {
      popup?.close();
      setRequestError(
        e instanceof Error ? e.message : "No se pudo registrar la consulta",
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };
  return (
    <>
      <dialog
        ref={dialog}
        className="cart-dialog"
        aria-labelledby="cart-title"
        onCancel={() => setCartOpen(false)}
        onClose={() => setCartOpen(false)}
        onClick={(event) => {
          if (event.target === event.currentTarget) setCartOpen(false);
        }}
      >
        <div className="cart-panel">
          <div className="cart-heading">
            <div>
              <span className="eyebrow">Tu selección</span>
              <h2 id="cart-title">
                Tu carrito<span>.</span>
              </h2>
            </div>
            <button
              className="icon-button"
              aria-label="Cerrar carrito"
              onClick={() => setCartOpen(false)}
            >
              <X size={24} />
            </button>
          </div>
          {cartLoading ? (
            <div className="cart-empty" role="status">
              Recuperando tu carrito…
            </div>
          ) : !cart.length ? (
            <div className="cart-empty">
              <ShoppingCart size={48} weight="light" />
              <h3>Tu carrito está vacío.</h3>
              <p>Agrega una carta para empezar.</p>
              <button className="button" onClick={() => setCartOpen(false)}>
                Ver catálogo <ArrowRight size={20} />
              </button>
            </div>
          ) : (
            <>
              <div className="cart-lines">
                {cart.map(({ item, count }) => (
                  <article className="cart-line" key={item.id}>
                    <div className="cart-art">
                      <ProductArt item={item} />
                    </div>
                    <div className="cart-line-content">
                      <h3>{item.card_printings?.canonical_name}</h3>
                      <p>{item.card_printings?.set_name}</p>
                      <p>
                        {variantLabel(item.condition)} ·{" "}
                        {languageLabel(item.card_printings?.language)}{" "}
                        {item.finish && `· ${variantLabel(item.finish)}`}
                      </p>
                      {stockQuantity(item) === null && (
                        <p>Disponibilidad por confirmar</p>
                      )}
                      <button
                        className="remove-button"
                        disabled={busy}
                        onClick={() => changeCount(item.id, 0)}
                      >
                        <Trash size={14} /> Quitar
                      </button>
                      <div className="cart-line-bottom">
                        <strong>
                          {formatPrice(item.approved_price_crc * count)}
                        </strong>
                        <div className="quantity-control">
                          <button
                            aria-label={`Reducir cantidad de ${item.card_printings?.canonical_name}`}
                            disabled={busy || count <= 1}
                            onClick={() => changeCount(item.id, count - 1)}
                          >
                            <Minus size={15} />
                          </button>
                          <span aria-label="Cantidad">{count}</span>
                          <button
                            aria-label={`Aumentar cantidad de ${item.card_printings?.canonical_name}`}
                            disabled={busy || count >= cartLimit(item)}
                            onClick={() => changeCount(item.id, count + 1)}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              <section className="order-summary">
                <h3>Resumen del pedido</h3>
                <div className="delivery-choice">
                  <label className="ops-field">
                    Entrega
                    <select
                      value={fulfillment}
                      disabled={busy}
                      onChange={(e) => {
                        setRequestError("");
                        setFulfillment(e.target.value as FulfillmentMethod);
                      }}
                    >
                      {fulfillmentMethods.map((method) => (
                        <option key={method} value={method}>
                          {fulfillmentLabel(method)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="delivery-hint">{deliveryMessage(fulfillment)}</p>
                </div>
                <div className="summary-row">
                  <span>Subtotal</span>
                  <strong>{formatPrice(subtotal)}</strong>
                </div>
                <div className="summary-row">
                  <span>Envío</span>
                  <span>
                    {fulfillment === "pickup"
                      ? "Sin costo de envío"
                      : "Por cotizar en WhatsApp"}
                  </span>
                </div>
                <div className="summary-total">
                  <span>
                    {fulfillment === "pickup"
                      ? "Total de cartas"
                      : "Total sin envío"}
                  </span>
                  <strong>{formatPrice(subtotal)}</strong>
                </div>
                {requestError && (
                  <div className="checkout-error-box">
                    <p role="alert" className="ops-error">
                      {requestError}
                    </p>
                    <button
                      className="button secondary checkout-fallback"
                      onClick={directCheckout}
                    >
                      Continuar por WhatsApp
                    </button>
                  </div>
                )}
                <button
                  className="button checkout-button"
                  disabled={busy}
                  onClick={checkout}
                >
                  {busy
                    ? "Registrando consulta…"
                    : samples || unconfirmed
                      ? "Consultar disponibilidad"
                      : "Comprar por WhatsApp"}
                  <ArrowRight size={20} />
                </button>
                <p className="checkout-note">
                  {samples
                    ? "No necesitas cuenta. Precios de referencia; confirma disponibilidad por WhatsApp."
                    : "No necesitas cuenta. Confirma disponibilidad y entrega por WhatsApp."}
                </p>
              </section>
            </>
          )}
          <div className="cart-footer">
            <a href="/" className="brand">
              vego<span>.</span>singles
            </a>
          </div>
        </div>
      </dialog>
      {toast && (
        <div className="toast" role="status">
          <CheckCircle size={22} />
          <span>{toast}</span>
          <button aria-label="Cerrar notificación" onClick={dismissToast}>
            <X size={18} />
          </button>
        </div>
      )}
    </>
  );
}
