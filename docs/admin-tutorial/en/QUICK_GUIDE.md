# Vego Singles · Admin quick guide (English)

Quick reference for daily admin panel operations (version `22e410e`, updated October 22, 2026). The actual admin interface remains in Spanish; this guide names the Spanish buttons so you can find them. Spanish version: [../GUIA_RAPIDA.md](../GUIA_RAPIDA.md).

CSV templates included in this folder:
- [collectr-example.csv](collectr-example.csv) — small Collectr export example (demonstration only)
- [manual-card.csv](manual-card.csv) — template for manual card entry
- [sealed-product.csv](sealed-product.csv) — template for sealed products

## Admin links

- [Update store — Actualizar tienda](https://www.vego.singles/admin)
- [Inventory — Inventario](https://www.vego.singles/admin/inventario)
- [Pricing — Precios](https://www.vego.singles/admin/precios)
- [Manual import — Importaciones](https://www.vego.singles/admin/importaciones)
- [Customer requests — Solicitudes](https://www.vego.singles/admin/solicitudes)
- [Settings — Ajustes](https://www.vego.singles/admin/ajustes)
- [Users — Usuarios](https://www.vego.singles/admin/usuarios)

## Daily workflow

1. **Import missing variants:** Actualizar tienda → Importar cartas → CSV de Collectr → Importar y publicar. Read the counts for new, existing, excluded, and pending items.
2. **Resolve the queue:** Revisar una por una → check the reference → accept, or choose the final price → save and publish. Use Dejar para después if information is missing.
3. **Refresh prices:** choose Actualizar precios → Actualizar precios y publicar → review exceptions. Keep the fixed exchange rate at **₡500 per USD**.
4. **Receive more copies of an existing variant:** Inventario → select the item → Movimiento de stock → positive quantity change, reason, and Guardar. `+1` adds one copy; it does not set the total to one.
5. **Handle orders:** Solicitudes → agree on delivery and quote → reserve → record a sale after confirming payment → mark delivered after actual pickup or delivery.
6. **Verify the result:** open the public store and check the variant, language, availability, and final selling price.

## Import from Collectr

Open **Importaciones → Importar cartas** and drop a Collectr CSV or choose it from your device. You can also download the blank CSV template and fill one row per variant. Check the file name and row count before choosing **Importar y publicar**. In **Precios → Aprobar precios**, approve or reject a daily proposal to advance to the next card. Decisions are saved between visits.

Export the portfolio as CSV and keep the original column headers. Check the game, name, set, complete collector number, variant, condition, and quantity. Watchlist rows are not stock. The importer limit is 2 MB and 5,000 rows per batch.

**Importar y publicar** adds missing variants. Reimporting preserves stock for variants already present. Use an inventory adjustment to receive additional copies of those variants. Reference prices in an export still require the appropriate verification before publication.

Identities accepted from Collectr do not need another routine identity check. English is the default unless the title or metadata indicates another language. Correct genuine exceptions.

**collectr-example.csv** is a small demonstration file, not your real inventory. Use an original Collectr export for daily work.

## Add cards manually

1. Open **/admin/importaciones** and expand **Importación manual y ajuste de columnas**. This is the current manual-entry route.
2. Paste or upload **manual-card.csv**, replacing its example with the real item. Preserve headers and the complete collector number. Select the game and default language if missing from the row.
3. Give the batch a name and a unique receipt reference. Select **Recepción: sumar nuevas copias** for incoming copies. **Snapshot** reconciles total quantities and should be used only for an intentional stock count.
4. Click **Validar y previsualizar**. Fix row errors and use **Ajustar columnas** if needed. Previewing does not receive stock.
5. Click **Guardar lote para revisión** → **Revisar**. Select the correct catalog match or manually verify the item with evidence. Check language, condition, and finish → **Confirmar coincidencia**.
6. Once the row is **Lista**, choose the general receiving location if requested → **Incorporar filas listas**. Confirm that the row was incorporated.
7. Open the item in Inventario/Precios, save the verified selling price, and publish when ready. Manual receipts can remain drafts without approved prices; receiving stock and publishing are separate steps.

The advanced form still requests a receiving location. If none exists, create **GENERAL** under Ajustes → Ubicaciones. The main Collectr shortcut does not require organizing locations. If you use one general location, there is no need to make routine transfers.

## Add sealed products

Use **sealed-product.csv**, replacing the example with the actual product. Set `Kind` to `sealed` and condition to `Sealed Product`. Keep the exact name, game, set, language, and quantity. A collector number is not required. Verify the edition, contents, image, and price reference for the exact sealed product before publishing. Do not value a box using a single-card price.

## Prices, evidence, and costs

- **Precio encontrado** is an external reference: include the currency, source, exact link, date, and type. It must match the same variant.
- **Calcular precio en colones** creates a proposal. The fixed conversion is **1 USD = ₡500** before other policy adjustments.
- **Precio final en colones** is the intended customer selling price. Add the reason and click **Guardar precio en la tienda**. Check the saved confirmation.
- **Costo unitario** is what you paid per copy. Blank means unknown. Use zero only when the real cost was zero. An unknown cost cannot guarantee a margin.
- **Bloqueo de precio:** date + reason + Guardar preserves the price during automatic updates. Blank date + reason + Guardar releases the lock.
- **Descartar este cambio:** enter a reason and click **Descartar propuesta** to keep the current price. **Cambios pendientes** and **Consultas anteriores** show proposals and lookup history.

## Inventory tasks

Search and click the item name. Compare physical and available copies; reservations and quarantine can reduce availability. Changing language, condition, or finish requires reviewing pricing and publication again.

**Pausar publicación** hides a listing without deleting stock. **Lotes físicos** lets you confirm lot costs or apply/release quarantine with a reason. **Movimientos recientes** shows stock changes and references. **Exportar resultados CSV** exports the filtered results. Transfers move existing copies between locations and do not represent new purchases.

Recording a sale in Solicitudes already deducts stock. Do not deduct those copies again through a manual adjustment.

## Customer requests and delivery

- **Consulta:** review items, quantities, and delivery method. A shopping cart or inquiry does not reserve copies by itself.
- **Pending delivery charge:** agree on the amount through WhatsApp → Costo de envío acordado → reason → Confirmar costo de envío. Express is quoted per request (an amount such as **₡2,500 is only an example**, not a store-wide fee).
- **Actualizar cotización:** brings current prices into an inquiry. Discuss and confirm any change with the customer.
- **Confirmar reserva:** choose a duration; the form suggests 24 hours and allows 1–72. Check the Reservada status.
- **Registrar venta:** use after confirming payment and the agreed delivery total. Stock is deducted once.
- **Marcar entregada:** use after actual pickup or delivery.
- **Cancelar y liberar reserva:** for inquiries/reservations that will not proceed; enter a reason. This is not a return/refund flow for an already recorded sale.

## Settings, users, and activity

In **Ajustes**, keep the exchange rate at 500. Change margins, handling, or fees deliberately: policy changes invalidate pending proposals. In **Mi cuenta**, personally enter the current password, new password, and confirmation.

In **Usuarios**, an owner can create an account, grant an existing account access, change a role, reset a password, or revoke access. Check the email and role before submitting. **Propietario** administers everything; **Revisor** handles listing data and prices; **Stock** handles inventory and requests. Revoking access retains operation history.

In **Actualizar tienda → Actividad y herramientas avanzadas**, read the job queue, status, attempts, errors, and recent activity. **Procesar siguiente trabajo** advances the queue. **Reintentar** retries eligible failed jobs after checking the problem. Do not receive duplicate copies to fix a price-lookup error.
