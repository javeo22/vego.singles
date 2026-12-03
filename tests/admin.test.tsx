import { JSDOM } from "jsdom";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import type {
  MarketReference,
  PriceCheck,
} from "../lib/operations/price-verification";
const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "https://example.com/admin",
});
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLDialogElement: dom.window.HTMLDialogElement,
  FormData: dom.window.FormData,
  MutationObserver: dom.window.MutationObserver,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
});
Object.defineProperty(globalThis, "navigator", {
  value: dom.window.navigator,
  configurable: true,
});
const React = await import("react");
const { render, screen, within, cleanup, waitFor, fireEvent } =
  await import("@testing-library/react");
const { default: userEvent } = await import("@testing-library/user-event");
const { InventoryPanel } = await import("../components/admin/inventory");
const { ImportsPanel } = await import("../components/admin/imports");
const { PricesPanel } = await import("../components/admin/prices");
const { PriceExchange } = await import("../components/admin/price-exchange");
const { commandSchema } = await import("../lib/operations/validation");
const { AccountSettings } =
  await import("../components/admin/account-settings");
const { UsersPanel } = await import("../components/admin/users");
const { PriceCheckPanel, PriceCheckResults } =
  await import("../components/admin/price-check");
const originalFetch = globalThis.fetch;
afterEach(() => {
  cleanup();
  globalThis.fetch = originalFetch;
  dom.window.history.replaceState({}, "", "/admin");
});
const id = "00000000-0000-4000-8000-000000000021";
const row = {
  listing_id: id,
  card_printing_id: "00000000-0000-4000-8000-000000000022",
  canonical_name: "Swinub",
  set_name: "Battle Partners",
  collector_number: "106/100",
  language: "ja",
  game: "pokemon",
  condition: "Near Mint",
  finish: "Holofoil",
  quantity: 3,
  available_quantity: 3,
  approved_price_crc: 1500,
  identity_verified: true,
  price_verified: true,
  published: false,
  cost_confirmed: false,
  stock_revision: 0,
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
const datedReference: MarketReference = {
  id: "tcgcsv:123:Holofoil:USD",
  amount: 20.19,
  currency: "USD",
  marketplace: "tcgplayer",
  feed: "tcgcsv",
  sourceUrl: "https://www.tcgplayer.com/product/123",
  providerUpdatedAt: "2026-10-07T12:34:56.789Z",
  timestampBasis: "feed_published",
  checkedAt: "2026-10-07T13:00:00Z",
  productId: "123",
  finish: "Holofoil",
  conditionCoverage: "market_aggregate",
  freshness: "fresh",
};
function priceReport(overrides: Partial<PriceCheck> = {}): PriceCheck {
  return {
    version: 1,
    jobId: "00000000-0000-4000-8000-000000000041",
    checkedAt: "2026-10-07T13:00:00Z",
    fingerprint: "fixture",
    variantSnapshot: {
      listingId: id,
      printingId: row.card_printing_id,
      game: row.game,
      name: row.canonical_name,
      set: row.set_name,
      number: row.collector_number,
      language: "en",
      condition: row.condition,
      finish: row.finish,
      treatment: "standard",
      kind: "single",
      provider: "pokemontcg",
      externalId: "fixture",
      tcgplayerId: "123",
      identityVerified: true,
    },
    status: "reference_available",
    references: [datedReference],
    failures: [],
    warnings: [],
    independentMarkets: 1,
    recommendedId: datedReference.id,
    maxAgeHours: 72,
    manualReviewRequired: true,
    ...overrides,
  };
}
const exchangeFixture = {
  fx: 510,
  fx_at: new Date().toISOString(),
  fx_source: "https://www.bccr.fi.cr/",
};
function updateFixture() {
  return {
    id: "00000000-0000-4000-8000-000000000040",
    listing_id: id,
    status: "pending",
    current_price_crc: 1500,
    suggested_price_crc: 10500,
    created_at: new Date().toISOString(),
    readiness: {
      code: "ready",
      canApprove: true,
      message:
        "Referencia vigente. Puedes editar el precio final y guardar el cambio.",
      action: "edit",
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
      minimumPriceCrc: 7500,
      currentPriceCrc: 1500,
      checkedAt: new Date().toISOString(),
    },
    calculation: {
      marketTargetCrc: 10300,
      floorCrc: 7500,
      fx: 510,
      fxAt: exchangeFixture.fx_at,
      warnings: ["Costo por confirmar"],
      priceCheck: {
        reference: datedReference,
        warnings: ["El feed no ofrece precios por condición"],
      },
    },
    listings: {
      condition: "Near Mint",
      finish: "Holofoil",
      card_printings: {
        canonical_name: row.canonical_name,
        set_name: row.set_name,
        collector_number: row.collector_number,
        language: "en",
      },
    },
  };
}
function mock(handle: (url: URL, body: any) => Response) {
  globalThis.fetch = (async (url, options) =>
    handle(
      new URL(String(url), "https://example.com"),
      options?.body ? JSON.parse(String(options.body)) : null,
    )) as typeof fetch;
}

test("admin inventory requests server pages beyond the first hundred", async () => {
  const pages: number[] = [];
  mock((u) => {
    if (u.searchParams.get("type") === "inventory") {
      pages.push(Number(u.searchParams.get("page")));
      return json({ rows: [row], total: 120 });
    }
    return json({ rows: [], total: 0 });
  });
  render(<InventoryPanel role="owner" revision={0} onDone={() => {}} />);
  await screen.findByRole("button", { name: "Swinub" });
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(screen.getByRole("button", { name: "Siguiente" }));
  await waitFor(() => assert.ok(pages.includes(1)));
  await user.click(screen.getByRole("button", { name: "Siguiente" }));
  await waitFor(() => assert.ok(pages.includes(2)));
  assert.ok(screen.getByText(/página 3/));
});
test("stock form retains the operation key after a failed response", async () => {
  const sent: any[] = [];
  mock((u, b) => {
    if (b) {
      sent.push(b);
      return sent.length === 1
        ? json({ error: "Intenta de nuevo" }, 502)
        : json({ message: "Registrado" });
    }
    if (u.searchParams.get("type") === "inventory")
      return json({ rows: [row], total: 1 });
    if (u.searchParams.get("type") === "locations")
      return json({
        rows: [{ code: "SHELF1", label: "Estante", active: true }],
        total: 1,
      });
    return json({ rows: [], total: 0 });
  });
  render(<InventoryPanel role="stock" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(await screen.findByRole("button", { name: "Swinub" }));
  const delta = await screen.findByLabelText("Cambio (+ ingreso / − salida)");
  const form = delta.closest("form")!;
  await user.type(delta, "2");
  await user.type(
    within(form).getByLabelText("Motivo"),
    "Recepción verificada",
  );
  await waitFor(() =>
    assert.equal(
      (within(form).getByLabelText("Ubicación") as HTMLSelectElement).value,
      "SHELF1",
    ),
  );
  await user.click(within(form).getByRole("button", { name: "Guardar" }));
  await screen.findByText("Intenta de nuevo");
  await user.click(within(form).getByRole("button", { name: "Guardar" }));
  await waitFor(() => assert.equal(sent.length, 2));
  assert.equal(sent[0].key, sent[1].key);
  assert.equal(sent[0].payload.delta, 2);
});
test("import review preserves Japanese language and full collector number", async () => {
  const batch = "00000000-0000-4000-8000-000000000030",
    rowId = "00000000-0000-4000-8000-000000000031";
  const sent: any[] = [];
  const normalized = {
    rowNumber: 2,
    name: "Swinub (JP)",
    setName: "Battle Partners",
    collectorNumber: "106/100",
    game: "pokemon",
    language: "ja",
    condition: "Near Mint",
    finish: "Holofoil",
    quantity: 1,
    acquisitionCostCrc: null,
    provider: "",
    externalId: "",
    treatment: "poke ball pattern",
    kind: "single",
    errors: [],
    raw: {},
  };
  mock((u, b) => {
    if (b) {
      sent.push(b);
      if (b.action === "preview_import")
        return json({
          rows: [normalized],
          headers: ["Name", "Set", "Number"],
          total: 1,
        });
      if (b.action === "stage_import")
        return json({ id: batch, message: "Lote guardado" });
      return json({ message: "Verificada" });
    }
    const t = u.searchParams.get("type");
    if (t === "batches")
      return json({
        rows: [
          {
            id: batch,
            name: "Prueba",
            mode: "receipt",
            created_at: new Date().toISOString(),
          },
        ],
        total: 1,
      });
    if (t === "imports")
      return json({
        rows: [
          {
            id: rowId,
            row_number: 2,
            normalized,
            status: "needs_review",
            candidates: [
              {
                id: "tcgdex:sv9-106",
                name: "Swinub",
                setName: "Battle Partners",
                collectorNumber: "106/100",
                game: "pokemon",
                language: "ja",
                provider: "tcgdex",
                externalId: "sv9-106",
                imageUrl: null,
                verified: false,
                treatment: "standard",
                kind: "single",
              },
            ],
            errors: [],
          },
        ],
        total: 1,
      });
    if (t === "locations")
      return json({
        rows: [{ code: "SHELF1", label: "Estante", active: true }],
        total: 1,
      });
    return json({ rows: [], total: 0 });
  });
  render(<ImportsPanel role="owner" revision={0} onDone={() => {}} />);
  assert.equal(
    (
      screen.getByRole("option", {
        name: "One Piece",
      }) as HTMLOptionElement
    ).value,
    "one-piece",
  );
  const user = userEvent.setup({ document: dom.window.document });
  await user.type(
    screen.getByLabelText("Pegar lista con encabezados"),
    "Name,Set,Number\nSwinub (JP),Battle Partners,106/100",
  );
  await user.click(
    screen.getByRole("button", { name: "Validar y previsualizar" }),
  );
  await screen.findByText(
    /1 filas detectadas\. Las primeras 10 aparecen aquí\./,
  );
  await user.click(
    screen.getByRole("button", { name: "Guardar lote para revisión" }),
  );
  await user.click(await screen.findByRole("button", { name: "Revisar" }));
  await user.type(
    screen.getByLabelText("Evidencia / motivo"),
    "Verificada con la carta física",
  );
  await user.click(
    screen.getByRole("button", { name: "Confirmar coincidencia" }),
  );
  await waitFor(() =>
    assert.ok(sent.some((b) => b.action === "resolve_import")),
  );
  const p = sent.find((b) => b.action === "resolve_import").payload;
  assert.equal(p.language, "ja");
  assert.equal(p.candidate.collectorNumber, "106/100");
  assert.equal(p.candidate.name, "Swinub");
  assert.equal(p.candidate.treatment, "poke ball pattern");
  await user.click(screen.getByRole("button", { name: "Revisar" }));
  await user.click(
    screen.getByRole("button", { name: /Swinub.*Battle Partners.*106/ }),
  );
  assert.equal(
    (screen.getByLabelText("Tratamiento / edición") as HTMLInputElement).value,
    "poke ball pattern",
  );
  await user.type(
    screen.getByLabelText("Evidencia / motivo"),
    "Tratamiento confirmado físicamente",
  );
  await user.click(
    screen.getByRole("button", { name: "Confirmar coincidencia" }),
  );
  await waitFor(() =>
    assert.equal(sent.filter((b) => b.action === "resolve_import").length, 2),
  );
  assert.equal(
    sent.filter((b) => b.action === "resolve_import")[1].payload.candidate
      .treatment,
    "poke ball pattern",
  );
});
test("editing a final price exposes an expiry recovery action after a rejected save", async () => {
  const sent: any[] = [];
  mock((u, b) => {
    if (b) {
      sent.push(b);
      return json({ error: "Propuesta vencida: precio cambió" }, 409);
    }
    if (u.searchParams.get("type") === "settings")
      return json({ rows: [exchangeFixture] });
    if (u.searchParams.get("type") === "price_updates") {
      const proposal = updateFixture();
      if (sent.length)
        proposal.readiness = {
          ...proposal.readiness,
          canApprove: false,
          code: "expired",
          action: "refresh",
          message:
            "El precio de mercado venció. Consulta un precio actualizado.",
        };
      return json({
        rows: [proposal],
        total: 1,
        readyCount: sent.length ? 0 : 1,
        blockedCount: sent.length ? 1 : 0,
      });
    }
    return json({ rows: [], total: 0 });
  });
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(screen.getByRole("button", { name: "Cambios pendientes" }));
  await user.click(
    await screen.findByRole("button", { name: "Revisar y editar precio" }),
  );
  assert.ok(screen.getByText("El feed no ofrece precios por condición"));
  await user.clear(screen.getByLabelText("Precio final en colones"));
  await user.type(screen.getByLabelText("Precio final en colones"), "9800");
  await user.type(
    screen.getByLabelText("Motivo del cambio"),
    "Cotización revisada",
  );
  await user.click(
    screen.getByRole("button", { name: "Guardar precio en la tienda" }),
  );
  await screen.findByText(
    "El precio de mercado venció. Consulta un precio actualizado.",
  );
  assert.equal(sent[0].action, "approve_price");
  assert.equal(sent[0].payload.priceCrc, 9800);
  assert.equal(sent[0].payload.expectedPriceCrc, 10500);
  await screen.findByRole("button", {
    name: "Consultar un precio actualizado",
  });
  assert.equal(
    screen.queryByRole("button", { name: "Guardar precio en la tienda" }),
    null,
  );
});

test("account settings require confirmation and clear password fields after changing them", async () => {
  const sent: any[] = [];
  const done: string[] = [];
  mock((u, b) => {
    if (b) {
      sent.push({ path: u.pathname, ...b });
      return json({ message: "Contraseña cambiada" });
    }
    return json({ rows: [] });
  });
  render(<AccountSettings onDone={(message) => done.push(message)} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.type(
    screen.getByLabelText("Contraseña actual"),
    "CurrentFixture!",
  );
  await user.type(screen.getByLabelText("Nueva contraseña"), "Eight456");
  await user.type(
    screen.getByLabelText("Confirmar nueva contraseña"),
    "Wrong456",
  );
  await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
  assert.equal(
    (await screen.findByRole("alert")).textContent,
    "Las contraseñas no coinciden.",
  );
  assert.equal(sent.length, 0);
  await user.clear(screen.getByLabelText("Confirmar nueva contraseña"));
  await user.type(
    screen.getByLabelText("Confirmar nueva contraseña"),
    "Eight456",
  );
  await user.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
  await waitFor(() => assert.equal(done.length, 1));
  assert.equal(sent[0].path, "/api/admin/account");
  assert.equal(
    (screen.getByLabelText("Nueva contraseña") as HTMLInputElement).value,
    "",
  );
});

test("users tab protects the owner's own row and creates password accounts through a separate endpoint", async () => {
  const sent: any[] = [];
  mock((u, b) => {
    if (b) {
      sent.push({ path: u.pathname, ...b });
      return json({ message: "Usuario creado" });
    }
    return json({
      rows: [
        {
          email: "owner@example.com",
          role: "owner",
          created_at: new Date().toISOString(),
        },
      ],
      currentEmail: "owner@example.com",
      total: 1,
    });
  });
  render(<UsersPanel role="owner" revision={0} onDone={() => {}} />);
  const own = await screen.findByRole("button", {
    name: "Administrar owner@example.com",
  });
  assert.equal((own as HTMLButtonElement).disabled, true);
  const user = userEvent.setup({ document: dom.window.document });
  await user.type(
    screen.getByLabelText("Correo del nuevo usuario"),
    "new@example.com",
  );
  await user.type(screen.getByLabelText("Contraseña inicial"), "Eight456");
  await user.type(
    screen.getByLabelText("Confirmar contraseña del usuario"),
    "Eight456",
  );
  await user.click(screen.getByRole("button", { name: "Crear usuario" }));
  await waitFor(() => assert.equal(sent.length, 1));
  assert.equal(sent[0].path, "/api/admin/users");
  assert.equal(sent[0].action, "create_user");
  assert.equal(sent[0].role, "stock");
});

test("price checks keep retry keys and only fill evidence after the reviewer chooses a dated reference", async () => {
  const sent: any[] = [];
  const reference = {
    id: "tcgdex:1:Non-foil:USD",
    amount: 2,
    currency: "USD",
    marketplace: "tcgplayer",
    feed: "tcgdex",
    sourceUrl: "https://www.tcgplayer.com/product/1",
    providerUpdatedAt: "2026-10-07T12:00:00Z",
    checkedAt: "2026-10-07T13:00:00Z",
    productId: "1",
    finish: "Non-foil",
    conditionCoverage: "market_aggregate",
    freshness: "fresh",
  };
  mock((url, body) => {
    assert.equal(url.pathname, "/api/admin/price-check");
    sent.push(body);
    return sent.length === 1
      ? json({ error: "Proveedor no disponible" }, 503)
      : json({
          report: {
            version: 1,
            checkedAt: "2026-10-07T13:00:00Z",
            fingerprint: "fixture",
            status: "reference_available",
            references: [reference],
            failures: [],
            warnings: [],
            independentMarkets: 1,
            recommendedId: reference.id,
            maxAgeHours: 72,
            manualReviewRequired: true,
          },
        });
  });
  const used: any[] = [];
  render(
    <PriceCheckPanel
      listing={{ ...row, language: "en" } as any}
      onUse={(r) => used.push(r)}
    />,
  );
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(
    screen.getByRole("button", { name: "Consultar precio de mercado" }),
  );
  assert.equal(
    (await screen.findByRole("alert")).textContent,
    "Proveedor no disponible Puedes volver a intentar la consulta.",
  );
  await user.click(
    screen.getByRole("button", { name: "Consultar precio de mercado" }),
  );
  await screen.findByText("Precio listo para calcular");
  assert.equal(sent[0].key, sent[1].key);
  assert.equal(used.length, 0);
  await user.click(
    screen.getByRole("button", { name: "Preparar precio en colones" }),
  );
  assert.equal(used[0].amount, 2);
  assert.equal(used[0].providerUpdatedAt, "2026-10-07T12:00:00Z");
});

test("price-check results expose an undated feed without offering it as verified evidence", () => {
  render(
    <PriceCheckResults
      report={{
        version: 1,
        checkedAt: "2026-10-07T13:00:00Z",
        fingerprint: "fixture",
        variantSnapshot: {
          listingId: row.listing_id,
          printingId: null,
          game: "pokemon",
          name: "Test Card",
          set: "Test Set",
          number: "1",
          language: "en",
          condition: "Near Mint",
          finish: "Non-foil",
          treatment: "standard",
          kind: "single",
          provider: "scryfall",
          externalId: "id",
          tcgplayerId: null,
          identityVerified: true,
        },
        status: "needs_review",
        references: [
          {
            id: "undated",
            amount: 2,
            currency: "USD",
            marketplace: "tcgplayer",
            feed: "scryfall",
            sourceUrl: "https://scryfall.com/card/id",
            providerUpdatedAt: null,
            checkedAt: "2026-10-07T13:00:00Z",
            productId: "id",
            finish: "Non-foil",
            conditionCoverage: "market_aggregate",
            freshness: "unknown",
          },
        ],
        failures: [],
        warnings: [],
        independentMarkets: 0,
        recommendedId: null,
        maxAgeHours: 72,
        manualReviewRequired: true,
      }}
      onUse={() =>
        assert.fail("Undated reference cannot be used automatically")
      }
    />,
  );
  assert.ok(screen.getByText("Fecha no publicada"));
  assert.ok(screen.getByText("No podemos confirmar si está actualizado"));
  assert.ok(
    screen.getByRole("heading", { name: "No hay un precio vigente para usar" }),
  );
  assert.equal(
    screen.queryByRole("button", { name: "Preparar precio en colones" }),
    null,
  );
});

test("guided pricing preserves the saved reference and opens review without approving", async () => {
  const report = priceReport();
  const sent: any[] = [];
  const done: string[] = [];
  mock((url, body) => {
    if (url.pathname === "/api/admin/price-check") return json({ report });
    if (body) {
      sent.push(body);
      return json({ id: updateFixture().id, message: "Calculado" });
    }
    if (url.searchParams.get("type") === "settings")
      return json({ rows: [exchangeFixture] });
    if (url.searchParams.get("type") === "price_updates")
      return json({ rows: [updateFixture()], total: 1 });
    return url.searchParams.get("type") === "inventory"
      ? json({ rows: [{ ...row, language: "en" }], total: 1 })
      : json({ rows: [], total: 0 });
  });
  render(
    <PricesPanel role="owner" revision={0} onDone={(m) => done.push(m)} />,
  );
  const user = userEvent.setup({ document: dom.window.document });
  assert.ok(screen.getByRole("heading", { name: "1. Elige una carta" }));
  assert.equal(
    screen.queryByRole("button", { name: "Calcular precio en colones" }),
    null,
  );
  assert.equal(
    screen.queryByRole("button", { name: "Preparar consultas en lote" }),
    null,
  );
  await user.click(await screen.findByRole("button", { name: /^Swinub/ }));
  await user.click(
    screen.getByRole("button", { name: "Consultar precio de mercado" }),
  );
  const next = await screen.findByRole("button", {
    name: "Preparar precio en colones",
  });
  assert.equal(sent.length, 0);
  const sources = screen
    .getByText("Ver precios y fuentes (1)")
    .closest("details");
  assert.equal(sources?.open, false);
  await user.click(next);
  const calculate = screen.getByRole("button", {
    name: "Calcular precio en colones",
  });
  await user.click(calculate);
  assert.equal(
    sent.length,
    0,
    "Physical confirmation is required before calculating",
  );
  await user.click(
    screen.getByRole("checkbox", { name: /Revisé que esta referencia/ }),
  );
  await user.click(calculate);
  await screen.findByRole("heading", { name: "4. Define y guarda el precio" });
  await screen.findByLabelText("Precio final en colones");
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action, "evidence");
  assert.deepEqual(sent[0].payload, {
    id,
    amount: datedReference.amount,
    currency: datedReference.currency,
    provider: "tcgplayer-via-tcgcsv",
    sourceUrl: datedReference.sourceUrl,
    observedAt: "2026-10-07T12:34:56.789Z",
    priceType: "market_reference",
    priceCheckId: report.jobId,
    priceReferenceId: datedReference.id,
    exactVariant: true,
  });
  assert.match(done[0], /edita el precio final/);
  assert.equal(
    screen
      .getByRole("button", { name: "Actualizar una carta" })
      .getAttribute("aria-pressed"),
    "true",
  );
});

test("unconfirmed cards link directly to inventory and cannot use a market reference", () => {
  const report = priceReport();
  report.variantSnapshot.identityVerified = false;
  render(
    <PriceCheckResults
      report={report}
      onUse={() => assert.fail("Identity is pending")}
    />,
  );
  assert.ok(screen.getByRole("heading", { name: "Primero confirma la carta" }));
  assert.equal(
    screen
      .getByRole("link", { name: "Confirmar carta en Inventario" })
      .getAttribute("href"),
    `/admin/inventario?listing=${id}`,
  );
  assert.equal(
    screen.queryByRole("button", { name: "Preparar precio en colones" }),
    null,
  );
});

for (const scenario of [
  {
    name: "EUR-only",
    title: "Encontramos un precio solo en euros",
    references: [
      {
        ...datedReference,
        id: "eur",
        currency: "EUR" as const,
        marketplace: "cardmarket" as const,
      },
    ],
  },
  {
    name: "stale",
    title: "No hay un precio vigente para usar",
    references: [{ ...datedReference, freshness: "stale" as const }],
  },
  {
    name: "conflicting",
    title: "Los precios no coinciden",
    references: [
      datedReference,
      { ...datedReference, id: "other", amount: 40 },
    ],
  },
]) {
  test(`${scenario.name} results explain the next step and require manual evidence`, () => {
    render(
      <PriceCheckResults
        report={priceReport({
          status: "needs_review",
          recommendedId: null,
          references: scenario.references,
        })}
        onUse={() => assert.fail("Cannot continue with this result")}
        onManual={() => {}}
      />,
    );
    assert.ok(screen.getByRole("heading", { name: scenario.title }));
    assert.equal(
      screen.queryByRole("button", { name: "Preparar precio en colones" }),
      null,
    );
    assert.ok(
      screen.getByRole("button", { name: "Ingresar un precio manual" }),
    );
  });
}

test("inventory links open the requested card rather than the first search result", async () => {
  dom.window.history.replaceState({}, "", `/admin/inventario?listing=${id}`);
  const unrelated = {
    ...row,
    listing_id: "00000000-0000-4000-8000-000000000050",
    canonical_name: "Unrelated Card",
  };
  mock(() => json({ rows: [unrelated, row], total: 2 }));
  render(<InventoryPanel role="owner" revision={0} onDone={() => {}} />);
  const detail = await screen.findByRole("region", {
    name: "Detalle de inventario",
  });
  assert.ok(within(detail).getByRole("heading", { name: "Swinub" }));
  assert.equal(
    within(detail).queryByRole("heading", { name: "Unrelated Card" }),
    null,
  );
});

test("history filters price jobs and requires a fresh consultation before calculating", async () => {
  const requests: URL[] = [];
  mock((u) => {
    requests.push(u);
    if (u.pathname === "/api/admin/price-check")
      return json({ report: priceReport() });
    if (u.searchParams.get("type") === "jobs")
      return json({
        rows: [
          {
            id: "job",
            entity_id: id,
            status: "needs_review",
            created_at: datedReference.checkedAt,
            result: { verification: priceReport() },
          },
        ],
        total: 1,
      });
    return json({ rows: [row], total: 1 });
  });
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(
    screen.getByRole("button", { name: "Consultas anteriores" }),
  );
  await user.click(await screen.findByText("Ver resultado de la consulta"));
  assert.ok(
    requests.some(
      (u) =>
        u.searchParams.get("type") === "jobs" &&
        u.searchParams.get("kind") === "refresh_price" &&
        !u.searchParams.has("status"),
    ),
  );
  assert.equal(
    screen.queryByRole("button", { name: "Preparar precio en colones" }),
    null,
  );
  await user.click(
    screen.getByRole("button", { name: "Consultar esta carta de nuevo" }),
  );
  await screen.findByRole("button", { name: "Preparar precio en colones" });
  assert.ok(requests.some((u) => u.pathname === "/api/admin/price-check"));
  assert.equal(
    screen.queryByRole("button", { name: "Calcular precio en colones" }),
    null,
  );
});

test("inline card confirmation requires physical comparison and continues with a fresh price check", async () => {
  const sent: any[] = [];
  let confirmed = false;
  mock((url, b) => {
    if (url.pathname === "/api/admin/price-check") {
      assert.ok(confirmed);
      return json({ report: priceReport() });
    }
    if (b) {
      sent.push(b);
      confirmed = true;
      return json({ message: "Carta confirmada" });
    }
    if (url.searchParams.get("type") === "settings")
      return json({ rows: [exchangeFixture] });
    return json({
      rows: [{ ...row, language: "en", identity_verified: confirmed }],
      total: 1,
    });
  });
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(await screen.findByRole("button", { name: /^Swinub/ }));
  assert.ok(
    screen.getByRole("heading", {
      name: "2. Confirma los datos de esta carta",
    }),
  );
  assert.equal(
    screen.queryByRole("button", { name: "Consultar precio de mercado" }),
    null,
  );
  await user.click(
    screen.getByRole("button", { name: "Confirmar datos y consultar precio" }),
  );
  assert.equal(sent.length, 0);
  await user.click(
    screen.getByRole("checkbox", { name: /Comparé la carta física/ }),
  );
  await user.click(
    screen.getByRole("button", { name: "Confirmar datos y consultar precio" }),
  );
  await screen.findByRole("button", { name: "Preparar precio en colones" });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action, "confirm_card");
  assert.equal(sent[0].payload.confirmed, true);
  assert.equal(sent[0].payload.expected.printingId, row.card_printing_id);
  assert.equal(sent[0].payload.expected.number, row.collector_number);
  assert.equal(sent[0].payload.acquisitionCostCrc, undefined);
});

test("invalid final prices disable saving while leaving the input editable for correction", async () => {
  mock((url) =>
    url.searchParams.get("type") === "price_updates"
      ? json({
          rows: [updateFixture()],
          total: 1,
          readyCount: 1,
          blockedCount: 0,
        })
      : json({ rows: [exchangeFixture] }),
  );
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(screen.getByRole("button", { name: "Cambios pendientes" }));
  await user.click(
    await screen.findByRole("button", { name: "Revisar y editar precio" }),
  );
  const input = screen.getByLabelText(
    "Precio final en colones",
  ) as HTMLInputElement;
  await user.clear(input);
  assert.equal(input.disabled, false);
  assert.equal(input.closest("fieldset")!.disabled, false);
  assert.equal(
    (
      screen.getByRole("button", {
        name: "Guardar precio en la tienda",
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
  await user.type(input, "7000");
  assert.ok(screen.getByRole("alert"));
  await user.clear(input);
  await user.type(input, "9800");
  assert.equal(input.value, "9800");
  assert.equal(
    (
      screen.getByRole("button", {
        name: "Guardar precio en la tienda",
      }) as HTMLButtonElement
    ).disabled,
    false,
  );
});

test("missing exchange does not lock manual fields or prevent a CRC-only calculation", async () => {
  mock((url) =>
    url.searchParams.get("type") === "settings"
      ? json({ rows: [{ fx: null, fx_at: null, fx_source: null }] })
      : json({ rows: [{ ...row, language: "en" }], total: 1 }),
  );
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(await screen.findByRole("button", { name: /^Swinub/ }));
  await user.click(
    screen.getByRole("button", { name: "Ingresar un precio manual" }),
  );
  const calculate = screen.getByRole("button", {
    name: "Calcular precio en colones",
  }) as HTMLButtonElement;
  assert.equal(calculate.disabled, true);
  assert.equal(
    (screen.getByLabelText("Moneda") as HTMLSelectElement).disabled,
    false,
  );
  await user.selectOptions(screen.getByLabelText("Moneda"), "CRC");
  assert.equal(calculate.disabled, false);
});

test("an owner can submit a manual exchange rate without a reference link", async () => {
  const sent: any[] = [],
    done: string[] = [];
  mock((_url, body) => {
    const parsed = commandSchema.parse(body);
    sent.push(parsed);
    return json({ message: "Tipo de cambio guardado" });
  });
  render(
    <PriceExchange
      role="owner"
      settings={{ fx: null, fx_at: null }}
      onDone={(m) => done.push(m)}
    />,
  );
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(
    screen.getByRole("button", { name: "Configurar tipo de cambio" }),
  );
  await user.type(screen.getByLabelText("Colones por 1 dólar"), "510.25");
  (
    screen.getByLabelText("Fecha y hora del tipo de cambio") as HTMLInputElement
  ).value = "2026-10-08T10:00";
  await user.click(
    screen.getByRole("button", { name: "Guardar tipo de cambio" }),
  );
  await waitFor(() => assert.equal(done.length, 1));
  assert.equal(sent.length, 1);
  assert.equal(sent[0].action, "set_price_fx");
  assert.equal(sent[0].payload.fx, 510.25);
  assert.equal(sent[0].payload.sourceUrl, null);
  for (const sourceUrl of [undefined, null, "", "https://www.bccr.fi.cr/"]) {
    assert.equal(
      commandSchema.safeParse({
        ...sent[0],
        payload: { ...sent[0].payload, sourceUrl },
      }).success,
      true,
    );
  }
  assert.equal(
    commandSchema.safeParse({
      ...sent[0],
      payload: { ...sent[0].payload, sourceUrl: "http://example.com/" },
    }).success,
    false,
  );
});

test("expired proposals have a targeted recovery action instead of an approval form", async () => {
  const p = updateFixture();
  p.readiness = {
    ...p.readiness,
    canApprove: false,
    code: "expired",
    action: "refresh",
    message: "La referencia venció. Consulta un precio actualizado.",
  };
  const sent: any[] = [];
  mock((url, b) => {
    if (b) {
      sent.push(b);
      return json({ report: priceReport() });
    }
    if (url.searchParams.get("type") === "price_updates")
      return json({
        rows: url.searchParams.get("group") === "blocked" ? [p] : [],
        total: url.searchParams.get("group") === "blocked" ? 1 : 0,
        readyCount: 0,
        blockedCount: 1,
      });
    if (url.searchParams.get("type") === "settings")
      return json({ rows: [exchangeFixture] });
    return json({
      rows: [{ ...row, language: "en", identity_verified: false }],
      total: 1,
    });
  });
  render(<PricesPanel role="owner" revision={0} onDone={() => {}} />);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(screen.getByRole("button", { name: "Cambios pendientes" }));
  await screen.findByRole("heading", {
    name: "Todavía no hay precios listos para guardar",
  });
  await user.click(
    screen.getByRole("button", { name: /Necesitan actualizarse/ }),
  );
  await user.click(
    await screen.findByRole("button", {
      name: "Consultar un precio actualizado",
    }),
  );
  await screen.findByRole("heading", {
    name: "2. Confirma los datos de esta carta",
  });
  assert.equal(
    screen.queryByRole("button", { name: "Guardar precio en la tienda" }),
    null,
  );
  assert.equal(sent.length, 0);
});

test("catalog comparisons remain visible for review without offering a price calculation or claiming a language", () => {
  const report = priceReport({
    status: "needs_review",
    references: [],
    recommendedId: null,
    variantSnapshot: {
      ...priceReport().variantSnapshot,
      language: "unknown",
      identityVerified: false,
    },
    catalogMatches: [
      {
        provider: "tcgcsv",
        externalId: "123",
        name: "Swinub",
        set: "Battle Partners",
        number: "106/100",
        sourceUrl: "https://www.tcgplayer.com/product/123",
        sourceLanguage: "unknown",
        scope: "exact_product",
        matchedFields: ["game", "set", "name", "number"],
      },
    ],
    comparisonReferences: [{ ...datedReference, sourceLanguage: "unknown" }],
  });
  render(
    <PriceCheckResults
      report={report}
      onUse={() => assert.fail("Unverified comparison used")}
    />,
  );
  assert.ok(screen.getByText(/Coincidencias de catálogo para revisar/));
  assert.ok(screen.getByText(/Idioma de la fuente: Sin confirmar/));
  assert.equal(
    screen.getByRole("link", { name: "Swinub" }).getAttribute("href"),
    "https://www.tcgplayer.com/product/123",
  );
  assert.equal(
    screen.queryByRole("button", { name: "Preparar precio en colones" }),
    null,
  );
  assert.equal(screen.queryByText("Precio listo para calcular"), null);
});

test("simple Collectr upload processes automatically without location, language or identity forms", async () => {
  const { StoreUpdatePanel } = await import("../components/admin/store-update");
  const sent: any[] = [];
  const empty = {
    run: null,
    total: 0,
    done: 0,
    updated: 0,
    unchanged: 0,
    review: 0,
    exceptions: [],
  };
  mock((_url, body) => {
    if (!body) return json(empty);
    sent.push(body);
    if (body.action === "import")
      return json({ ...empty, run: { id, status: "running" }, total: 1 });
    return json({
      ...empty,
      run: { id, status: "completed" },
      total: 1,
      done: 1,
      updated: 1,
    });
  });
  render(<StoreUpdatePanel role="owner" onDone={() => {}} />);
  await waitFor(() =>
    assert.equal(
      screen.queryByText("Cargando tu última actualización…") === null,
      true,
    ),
  );
  const csv =
    "Portfolio Name,Category,Set,Product Name,Card Number,Variance,Card Condition,Quantity,Watchlist\nMain,Pokemon,Black Bolt,Pikachu,1,Holofoil,Near Mint,1,false";
  const file = new dom.window.File([csv], "export.csv", { type: "text/csv" });
  Object.defineProperty(file, "text", { value: async () => csv });
  const user = userEvent.setup({ document: dom.window.document });
  assert.ok(screen.getByRole("link", { name: "descarga la plantilla CSV" }));
  const invalid = new dom.window.File(["wrong"], "bad.csv", {
    type: "text/csv",
  });
  Object.defineProperty(invalid, "text", { value: async () => "wrong\ncard" });
  await user.upload(screen.getByLabelText("CSV de Collectr"), invalid);
  await screen.findByText(/Faltan columnas de Collectr/);
  assert.equal(
    (
      screen.getByRole("button", {
        name: "Importar y publicar",
      }) as HTMLButtonElement
    ).disabled,
    true,
  );
  fireEvent.drop(screen.getByLabelText("CSV de Collectr").parentElement!, {
    dataTransfer: { files: [file] },
  });
  await screen.findByText("export.csv · 1 fila lista para importar.");
  await user.click(screen.getByRole("button", { name: "Importar y publicar" }));
  await screen.findByText("Actualización terminada");
  assert.deepEqual(
    sent.map((s) => s.action),
    ["import", "process"],
  );
  assert.equal(sent[0].text, csv);
  assert.equal(screen.queryByLabelText("Ubicación"), null);
  assert.equal(screen.queryByText("Confirmar datos"), null);
  assert.ok(screen.getByText("Actualizadas y publicadas"));
});

test("simple price update resumes automatically and accepts all proposed exceptions together", async () => {
  const { StoreUpdatePanel } = await import("../components/admin/store-update");
  const calls: string[] = [];
  const exception = {
    id,
    listingId: id,
    name: "Swinub",
    set: "Test Set",
    number: "1",
    before: 1000,
    after: 2000,
    reason: "El cambio supera 10%",
    canAccept: true,
  };
  let accepted = false;
  const completed = () => ({
    run: { id, status: "completed" },
    total: 1,
    done: 1,
    updated: accepted ? 1 : 0,
    unchanged: 0,
    review: accepted ? 0 : 1,
    exceptions: accepted ? [] : [exception],
  });
  mock((url, body) => {
    if (url.searchParams.get("daily") === "1")
      return json({
        release: new Date().toISOString(),
        automatic: false,
        changed: 1,
        unchanged: 2,
        review: 0,
        items: [],
      });
    if (!body)
      return json(
        accepted
          ? completed()
          : { ...completed(), run: { id, status: "running" }, done: 0 },
      );
    calls.push(body.action);
    if (body.action === "accept") {
      accepted = true;
      return json({ published: true });
    }
    return json(completed());
  });
  render(
    <StoreUpdatePanel role="owner" initialMode="prices" onDone={() => {}} />,
  );
  await screen.findByText("Precios pendientes");
  assert.ok(screen.getByText("Cambiarían de precio"));
  assert.deepEqual(calls, ["process"]);
  const user = userEvent.setup({ document: dom.window.document });
  await user.click(
    screen.getByRole("button", { name: "Aplicar 1 cambios propuestos" }),
  );
  await screen.findByText("Sin precios pendientes");
  assert.deepEqual(calls, ["process", "accept"]);
});

test("guided review advances after approval and after saving a manual price", async () => {
  const { ReviewQueue } = await import("../components/admin/review-queue");
  window.localStorage.clear();
  const other = "00000000-0000-4000-8000-000000000023";
  const cards = [
    {
      id,
      listingId: id,
      name: "Alpha",
      status: "review",
      set: "Test Set",
      number: "1",
      imageUrl: null,
      language: "unknown",
      condition: "Near Mint",
      finish: "Foil",
      game: "magic",
      before: 1000,
      after: 2000,
      reason: "Cambio de precio",
      canAccept: true,
      sourceUrl: "https://example.com/alpha",
      expected: { priceRevision: 1 },
      published: true,
      locked: false,
      minimumPrice: 1,
    },
    {
      id: other,
      listingId: other,
      name: "Beta",
      status: "review",
      set: "Other Set",
      number: "2",
      imageUrl: null,
      language: "unknown",
      condition: "Near Mint",
      finish: "Foil",
      game: "magic",
      before: 0,
      after: null,
      reason: "No hay precio único",
      canAccept: false,
      sourceUrl: null,
      expected: { priceRevision: 0 },
      published: false,
      locked: false,
      minimumPrice: 1,
    },
  ];
  const saved: any[] = [];
  mock((url, body) => {
    if (body) {
      saved.push(body);
      const card = cards.find((c) => c.id === body.id)!;
      card.status = "updated";
      card.before = body.price || Number(card.after);
      card.published = true;
      return json({ published: true });
    }
    return json({
      items: cards.filter((c) => c.status === "review"),
      selected:
        cards.find((c) => c.listingId === url.searchParams.get("listing")) ||
        null,
      running: false,
    });
  });
  const user = userEvent.setup({ document: dom.window.document });
  render(<ReviewQueue role="owner" onDone={() => {}} onResolved={() => {}} />);
  await user.click(
    await screen.findByRole("button", { name: "Revisar una por una" }),
  );
  await screen.findByRole("heading", { name: "Alpha" });
  assert.equal(
    (screen.getByRole("button", { name: "Siguiente" }) as HTMLButtonElement)
      .disabled,
    true,
  );
  await user.click(screen.getByRole("button", { name: "Aceptar y publicar" }));

  assert.equal(saved[0].price, null);
  await screen.findByRole("heading", { name: "Beta" });
  await user.type(screen.getByLabelText("Precio final en colones"), "1500");
  await user.click(
    screen.getByRole("button", { name: "Guardar precio y publicar" }),
  );
  await screen.findByText("Sin pendientes");
  assert.equal(saved[1].price, 1500);
  assert.equal(saved[1].action, "review");
  assert.deepEqual(saved[1].expected, { priceRevision: 0 });
  assert.equal(screen.queryByLabelText("Ubicación") === null, true);
  await screen.findByText("Sin pendientes");
  assert.ok(screen.getByText("Pendientes: 0"));
  window.localStorage.clear();
});

test("guided review retains failed decisions, skips without resolving and resumes at the saved card", async () => {
  const { ReviewQueue } = await import("../components/admin/review-queue");
  window.localStorage.clear();
  const other = "00000000-0000-4000-8000-000000000023";
  const cards = [id, other].map((listingId, index) => ({
    id: listingId,
    listingId,
    name: index ? "Beta" : "Alpha",
    status: "review",
    set: "Test",
    number: "1",
    language: "unknown",
    condition: "Near Mint",
    finish: "Foil",
    game: "magic",
    before: 0,
    after: null,
    reason: "Revisar referencia",
    canAccept: false,
    sourceUrl: null,
    expected: { priceRevision: 1 },
    locked: false,
    minimumPrice: 1,
  }));
  const writes: any[] = [];
  mock((url, body) => {
    if (body) {
      writes.push(body);
      return json({ error: "Los datos cambiaron. Recarga esta carta." }, 409);
    }
    return json({
      items: cards,
      selected:
        cards.find((c) => c.listingId === url.searchParams.get("listing")) ||
        null,
      running: false,
    });
  });
  const user = userEvent.setup({ document: dom.window.document });
  const first = render(
    <ReviewQueue role="owner" onDone={() => {}} onResolved={() => {}} />,
  );
  await user.click(
    await screen.findByRole("button", { name: "Revisar una por una" }),
  );
  await screen.findByRole("heading", { name: "Alpha" });
  await user.type(screen.getByLabelText("Precio final en colones"), "1200");
  await user.click(
    screen.getByRole("button", { name: "Guardar precio y publicar" }),
  );
  await screen.findByText("Los datos cambiaron. Recarga esta carta.");
  assert.equal(
    (screen.getByLabelText("Precio final en colones") as HTMLInputElement)
      .value,
    "1200",
  );
  assert.ok(screen.getByRole("heading", { name: "Alpha" }));
  await user.click(screen.getByRole("button", { name: "Dejar para después" }));
  await screen.findByRole("heading", { name: "Beta" });
  assert.equal(writes.length, 1);
  first.unmount();
  render(<ReviewQueue role="owner" onDone={() => {}} onResolved={() => {}} />);
  await user.click(
    await screen.findByRole("button", { name: "Revisar una por una" }),
  );
  await screen.findByRole("heading", { name: "Beta" });
  assert.equal(screen.queryByRole("heading", { name: "Alpha" }) === null, true);
  await user.click(screen.getByRole("button", { name: "Dejar para después" }));
  await screen.findByText("Revisión terminada");
  assert.ok(screen.getByText("Pendientes: 2"));
  await user.click(
    screen.getByRole("button", { name: "Revisar pendientes restantes" }),
  );
  await screen.findByRole("heading", { name: "Alpha" });
  assert.equal(writes.length, 1);
  window.localStorage.clear();
});

test("a fixed 500 exchange is labeled as a store setting without an expired-rate warning", async () => {
  render(
    <PriceExchange
      settings={{
        fx: 500,
        fx_mode: "fixed",
        fx_at: "2020-01-01T00:00:00Z",
        fx_source: null,
      }}
      role="reviewer"
      onDone={() => {}}
    />,
  );
  assert.ok(screen.getByRole("heading", { name: "1 USD = 500 colones" }));
  assert.ok(
    screen.getByText(
      "Tipo de cambio fijo de la tienda. Se conserva hasta que lo cambies.",
    ),
  );
  assert.equal(
    screen.queryByText("Falta configurar el cambio USD/CRC") === null,
    true,
  );
});

test("daily review keeps a failed decision open, advances after each saved decision and resumes from the server", async () => {
  const { DailyPrices } = await import("../components/admin/daily-prices");
  const items = [
    { id, name: "Alpha" },
    { id: "second", name: "Beta" },
  ].map((card) => ({
    ...card,
    decision: null as string | null,
    set: "Test",
    number: "1",
    finish: "Foil",
    condition: "Near Mint",
    language: "en",
    treatment: "standard",
    outcome: "changed",
    before: 1000,
    after: 1100,
  }));
  let fail = true;
  mock((_url, body) => {
    if (!body)
      return json({
        release: new Date().toISOString(),
        automatic: false,
        changed: 2,
        unchanged: 0,
        review: 0,
        items,
      });
    if (fail) {
      fail = false;
      return json({ error: "Intenta de nuevo." }, 503);
    }
    const card = items.find((i) => i.id === body.id)!;
    card.decision = body.decision;
    return json({ decision: card.decision });
  });
  const user = userEvent.setup({ document: dom.window.document });
  const view = render(<DailyPrices canEdit />);
  await user.click(
    await screen.findByRole("button", { name: "Aprobar precio" }),
  );
  await screen.findByText("Intenta de nuevo.");
  assert.ok(screen.getAllByRole("heading", { name: "Alpha" }).length > 0);
  await user.click(screen.getByRole("button", { name: "Aprobar precio" }));
  await screen.findByText("Alpha · Precio aprobado.");
  view.unmount();
  render(<DailyPrices canEdit />);
  await user.click(
    await screen.findByRole("button", { name: "Rechazar propuesta" }),
  );
  await screen.findByText("Terminaste las propuestas de este informe.");
  assert.deepEqual(
    items.map((i) => i.decision),
    ["approved", "rejected"],
  );
});
