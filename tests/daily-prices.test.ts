import test from "node:test";
import assert from "node:assert/strict";
import { actor, database, listing, owner } from "./database";
import { checkMarketPrice } from "../lib/operations/market-sources";
import { feedRelease } from "../lib/operations/daily-price-sync";

test("release marker must contain the provider's timestamp", async () => {
  assert.equal(
    await feedRelease(async () => new Response("2026-01-02T20:45:00+0000\n")),
    "2026-01-02T20:45:00.000Z",
  );
  await assert.rejects(feedRelease(async () => new Response("unavailable")));
});
test("daily pricing previews first, applies only eligible changes, and invalidates edited matches", async () => {
  const db = await database();
  const rpc = async (sql: string, args: unknown[] = []) =>
    (await db.query<{ v: any }>(sql, args)).rows[0]?.v;
  try {
    const id = await listing(db);
    const large = await listing(db),
      stable = await listing(db),
      locked = await listing(db),
      sold = await listing(db, 0);
    await db.exec("reset role; alter role service_role bypassrls");
    await db.query(
      "update card_printings set game='one-piece',treatment='alternate art' where id=(select card_printing_id from listings where id=$1)",
      [id],
    );
    await db.query(
      "update listings set price_locked_until=now()+interval '1 day' where id=$1",
      [locked],
    );
    await db.exec(
      "update operation_settings set fx_mode='fixed',fx=500,fx_at='2000-01-01'",
    );
    await actor(db, owner, "service_role");
    const inventory = () => rpc("select daily_price_inventory(null,100) v");
    const items = await inventory();
    assert.equal(items.length, 4);
    assert.ok(items.every((item: any) => item.id !== sold));
    const rows = items.map((i: any) => ({
      ...i,
      proof: {
        matched: true,
        product: { productId: 123 },
        reference: {
          amount: i.id === large ? 40 : i.id === stable ? 20 : 21,
          currency: "USD",
          productId: "123",
          feed: "tcgcsv",
          marketplace: "tcgplayer",
          finish: i.identity.finish,
          id: "tcgcsv:123:Holofoil:USD",
          sourceUrl: "https://www.tcgplayer.com/product/123",
          providerUpdatedAt: new Date().toISOString(),
          checkedAt: new Date().toISOString(),
          conditionCoverage: "market_aggregate",
          timestampBasis: "feed_published",
        },
      },
    }));
    const save = (release: string) =>
      rpc("select finish_daily_prices($1,$2,true) v", [
        release,
        JSON.stringify(rows),
      ]);
    const summary = () => rpc("select daily_price_summary() v");
    const amount = () =>
      rpc("select approved_price_crc v from listings where id=$1", [id]);
    const yesterday = new Date(Date.now() - 86400000).toISOString(),
      today = new Date().toISOString();
    await save(yesterday);
    assert.equal(await amount(), 10000);
    const preview = await summary();
    assert.deepEqual(
      [preview.automatic, preview.changed, preview.unchanged, preview.review],
      [false, 1, 1, 2],
    );
    await save(today);
    await save(today);
    assert.equal(await amount(), 10500);
    assert.equal((await summary()).automatic, true);
    assert.equal(
      await rpc(
        "select count(*)::int v from price_proposals where listing_id=$1",
        [id],
      ),
      1,
    );
    const quote = await rpc("select latest_daily_price($1) v", [id]);
    const report = await checkMarketPrice(
      {
        ...items.find((item: any) => item.id === id).printing,
        listing_id: id,
        card_printing_id: quote.expected.printingId,
      },
      "Near Mint",
      "Holofoil",
      async () => {
        throw Error("unexpected request");
      },
      72,
      quote,
    );
    assert.equal(report.recommendedId, quote.reference.id);
    const job = crypto.randomUUID();
    await db.query(
      "insert into operation_jobs(id,kind,entity_id,status,result) values($1,'refresh_price',$2,'needs_review',$3::jsonb)",
      [job, id, JSON.stringify({ verification: report })],
    );
    await actor(db);
    assert.ok(
      (
        await rpc(
          "select create_price_proposal_from_check($1,$2,$3,$4,true) v",
          [id, job, report.recommendedId, crypto.randomUUID()],
        )
      ).id,
    );
    await db.exec("reset role");
    await db.query("update listings set finish='Etched' where id=$1", [id]);
    await actor(db);
    assert.equal(await rpc("select latest_daily_price($1) v", [id]), null);
    await assert.rejects(save(today), /permission denied/);
    await db.exec("reset role; set role anon");
    await assert.rejects(summary(), /permission denied/);
  } finally {
    await db.close();
  }
});

test("a retry resumes saved set files and both listings use the same dated market feed", async () => {
  const release = new Date(Date.now() - 60000).toISOString();
  const documents = new Map<string, object>();
  const calls = new Map<string, number>();
  let completed = false;
  let rows: any[] = [];
  const { createClient } = await import("@supabase/supabase-js");
  const { syncDailyPrices } =
    await import("../lib/operations/daily-price-sync");
  const inventory = [1, 2].map((n) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    identity: {},
    expected: {},
    printing: {
      game: "one-piece",
      set_name: "Test set",
      canonical_name: "Hibari",
      collector_number: "OP11-010",
      language: "en",
      identity_verified: true,
      treatment: "standard",
      kind: "single",
    },
    listing: { condition: "Near Mint", finish: "Foil" },
  }));
  const db = createClient("https://test.supabase.co", "test", {
    auth: { persistSession: false },
    global: {
      fetch: async (input, init) => {
        const url = new URL(String(input)),
          name = url.pathname.split("/").pop();
        if (name === "daily_price_releases")
          return Response.json(completed ? [{ release_at: release }] : []);
        if (name === "operation_settings")
          return Response.json({
            fx_mode: "fixed",
            policy: { maxAgeHours: 72 },
          });
        if (name === "daily_price_inventory") return Response.json(inventory);
        if (name === "daily_price_documents") {
          if (init?.method === "POST") {
            const row = JSON.parse(String(init.body));
            documents.set(row.url, row.document);
            return new Response(null, { status: 201 });
          }
          const doc = documents.get(url.searchParams.get("url")!.slice(3));
          return Response.json(doc ? [{ document: doc }] : []);
        }
        if (name === "finish_daily_prices") {
          rows = JSON.parse(String(init!.body)).p_items;
          completed = true;
          return new Response(null, { status: 204 });
        }
        throw new Error("Unexpected database request: " + name);
      },
    },
  });
  const request: typeof fetch = async (input) => {
    const name = String(input).split("/").pop()!;
    calls.set(name, (calls.get(name) || 0) + 1);
    if (name === "last-updated.txt") return new Response(release);
    if (name === "groups")
      return Response.json({ results: [{ groupId: 12, name: "Test set" }] });
    if (name === "products")
      return Response.json({
        results: [
          {
            productId: 22,
            name: "Hibari",
            extendedData: [{ name: "Number", value: "OP11-010" }],
          },
        ],
      });
    if (name === "prices" && calls.get(name) === 1)
      return new Response(null, { status: 503 });
    if (name === "prices")
      return Response.json({
        lastUpdated: release,
        results: [{ productId: 22, subTypeName: "Foil", marketPrice: 2.5 }],
      });
    throw new Error("Unexpected provider request: " + name);
  };
  await assert.rejects(syncDailyPrices(db, false, request), /503/);
  assert.equal(completed, false);
  await syncDailyPrices(db, false, request);
  assert.equal(rows.length, 2);
  assert.ok(
    rows.every(
      (row) =>
        row.proof.reference.amount === 2.5 &&
        row.proof.reference.providerUpdatedAt === release &&
        row.proof.product.productId === 22,
    ),
  );
  assert.equal(calls.get("groups"), 1);
  assert.equal(calls.get("products"), 1);
  assert.equal(calls.get("prices"), 2);
  assert.equal((await syncDailyPrices(db, false, request)).skipped, true);
  assert.equal(calls.get("prices"), 2);
});

test("reviewers can decide each daily price once and cannot approve changed stock or prices", async () => {
  const db = await database();
  const get = async (sql: string, args: unknown[] = []) =>
    (await db.query<{ v: any }>(sql, args)).rows[0]?.v;
  try {
    const approve = await listing(db),
      reject = await listing(db),
      stale = await listing(db);
    await db.exec(
      "reset role; alter role service_role bypassrls; update operation_settings set fx_mode='fixed',fx=500",
    );
    await actor(db, owner, "service_role");
    const release = new Date().toISOString();
    const items = await get("select daily_price_inventory(null,50) v");
    const rows = items.map((item: any) => ({
      ...item,
      proof: {
        matched: true,
        product: { productId: 123 },
        reference: {
          amount: 30,
          currency: "USD",
          feed: "tcgcsv",
          productId: "123",
          finish: item.identity.finish,
          providerUpdatedAt: release,
          sourceUrl: "https://www.tcgplayer.com/product/123",
        },
      },
    }));
    await get("select finish_daily_prices($1,$2,false) v", [
      release,
      JSON.stringify(rows),
    ]);
    const decide = (id: string, value: string) =>
      get("select decide_daily_price($1,$2,$3) v", [release, id, value]);
    const { stock, reviewer } = await import("./database");
    await actor(db, stock);
    await assert.rejects(decide(reject, "rejected"), /permiso/i);
    await actor(db, reviewer);
    assert.equal(await decide(approve, "approved"), "approved");
    assert.equal(await decide(approve, "rejected"), "approved");
    assert.equal(await decide(reject, "rejected"), "rejected");
    assert.equal(await decide(reject, "approved"), "rejected");
    await db.exec("reset role");
    await db.query("update listings set approved_price_crc=8000 where id=$1", [
      stale,
    ]);
    await actor(db, reviewer);
    await assert.rejects(decide(stale, "approved"), /Cambió/);
    const report = await get("select daily_price_summary() v");
    assert.equal(report.items.filter((i: any) => i.decision).length, 2);
    assert.equal(
      await get("select approved_price_crc v from listings where id=$1", [
        approve,
      ]),
      15000,
    );
    assert.equal(
      await get("select approved_price_crc v from listings where id=$1", [
        reject,
      ]),
      10000,
    );
    assert.equal(
      await get(
        "select count(*)::integer v from price_proposals where reviewed_by=$1",
        [reviewer],
      ),
      1,
    );
  } finally {
    await db.close();
  }
});
