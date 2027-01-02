import { DatabaseSync } from "node:sqlite";
import assert from "node:assert/strict";
import { initialize, add, products, sell } from "./ledger.ts";
const db = new DatabaseSync(":memory:");
db.execSync = db.exec.bind(db);
db.runSync = (s, ...a) => db.prepare(s).run(...a);
db.getAllSync = (s, ...a) => db.prepare(s).all(...a);
initialize(db);
const p = { code: "001", name: "Suv", price: 12000, cost: 9000, stock: 50 };
add(db, p);
assert.throws(() => add(db, p));
const r = sell(db, "1", { "001": 3 }, 50000);
assert.deepEqual([r.total, r.profit, r.cash - r.total], [36000, 9000, 14000]);
assert.throws(() => sell(db, "1", { "001": 3 }, 50000));
assert.throws(() => sell(db, "2", { "001": 1 }, 1000));
assert.throws(() => sell(db, "3", { "001": 48 }, 999999));
assert.throws(() => sell(db, "4", { "001": 1, "002": 2 }, 999999));
assert.equal(products(db)[0].stock, 47);
assert.equal(db.prepare("select count(*) n from sales").get().n, 1);
console.log("OK");
const { refund, refunds, returnQuote } = await import("./ledger.ts");
const { emptyCheckout, changeQuantity, parseMoney } =
  await import("./checkout-state.ts");
const { receiptQR, receiptHtml } = await import("./receipt-format.ts");
let session = emptyCheckout("second");
session = changeQuantity(session, products(db)[0], 2);
session = { ...session, discount: "1001", cash: "30000", query: "Suv" };
const second = sell(
  db,
  session.id,
  session.basket,
  parseMoney(session.cash),
  parseMoney(session.discount),
);
assert.deepEqual(
  [second.subtotal, second.total, second.profit, second.cash - second.total],
  [24000, 22999, 4999, 7001],
);
const cleared = emptyCheckout("third");
assert.deepEqual(cleared, {
  id: "third",
  basket: {},
  cash: "",
  discount: "",
  query: "",
});
assert.notEqual(cleared.id, session.id);
assert.throws(() => sell(db, cleared.id, cleared.basket, 0));
assert.equal(products(db)[0].stock, 45);
assert.throws(() => sell(db, "invalid", { "001": 1 }, 50000, 12001));
assert.equal(products(db)[0].stock, 45);
assert.throws(() => refund(db, "bad", "second", "001", 3));
const first = refund(db, "r1", "second", "001", 1);
assert.equal(first.amount, 11500);
assert.throws(() => refund(db, "r1", "second", "001", 1));
const last = refund(db, "r2", "second", "001", 1);
assert.equal(first.amount + last.amount, second.total);
assert.equal(first.profit + last.profit, second.profit);
assert.throws(() => refund(db, "r3", "second", "001", 1));
assert.equal(products(db)[0].stock, 47);
assert.equal(refunds(db).length, 2);
assert.equal(returnQuote(r, "001", 0, 1).amount, 12000);
assert.equal(db.prepare("select count(*) n from sales").get().n, 2);
assert.equal(
  JSON.parse(
    db.prepare("SELECT receipt FROM sales WHERE id='second'").get().receipt,
  ).total,
  22999,
);
const html = receiptHtml({
  ...second,
  lines: [{ ...second.lines[0], name: "<test>&" }],
});
assert.ok(
  html.includes("&lt;test&gt;&amp;") &&
    html.includes("22 999") &&
    html.includes("FISKAL CHEK EMAS") &&
    html.includes("<svg"),
);
assert.ok(receiptQR(second).path.length > 100);
assert.throws(() => parseMoney("1e6"));
assert.throws(() => changeQuantity(cleared, products(db)[0], 48));
console.log("OK: discounts, next sale, refund, history, QR/HTML");
const {
  archiveProduct,
  archivedProducts,
  restoreProduct,
  restock,
  addExpense,
  expenses,
  getSetting,
  setSetting,
} = await import("./ledger.ts");
const { dailyReports, inventorySummary, storeDate } =
  await import("./daily-report.ts");
add(db, { code: "002", name: "Non", price: 5000, cost: 4000, stock: 1 });
assert.throws(() => archiveProduct(db, "002"));
const nonSale = sell(db, "non-sale", { "002": 1 }, 5000);
archiveProduct(db, "002");
assert.ok(!products(db).some((p) => p.code === "002"));
assert.equal(archivedProducts(db)[0].code, "002");
assert.ok(db.prepare("select receipt from sales where id='non-sale'").get());
const nonRefund = refund(db, "non-refund", "non-sale", "002", 1);
assert.equal(products(db).find((p) => p.code === "002").stock, 1);
assert.equal(archivedProducts(db).length, 0);
restock(db, "002", 2);
assert.equal(products(db).find((p) => p.code === "002").stock, 3);
assert.throws(() => restock(db, "002", -1));
add(db, { code: "003", name: "Choy", price: 10000, cost: 8000, stock: 0 });
archiveProduct(db, "003");
restoreProduct(db, "003");
assert.ok(products(db).some((p) => p.code === "003"));
assert.equal(inventorySummary(products(db)).empty.length, 1);
setSetting(db, "printer", "example");
assert.equal(getSetting(db, "printer"), "example");
const dayOne = Date.parse("2026-12-27T18:59:00Z"),
  dayTwo = Date.parse("2026-12-27T19:01:00Z");
assert.equal(storeDate(dayOne), "2026-12-27");
assert.equal(storeDate(dayTwo), "2026-12-28");
addExpense(db, "e1", "Elektr", 1000, dayOne);
assert.throws(() => addExpense(db, "e1", "Elektr", 1000, dayOne));
assert.throws(() => addExpense(db, "e2", "", -1, dayOne));
const daily = dailyReports(
  [
    { ...r, time: dayOne },
    { ...nonSale, time: dayTwo },
  ],
  [{ ...nonRefund, time: dayTwo }],
  expenses(db),
  "2026-12-28",
);
assert.deepEqual(
  daily.map((d) => [d.date, d.revenue, d.cost, d.gross, d.expense, d.net]),
  [
    ["2026-12-28", 0, 0, 0, 0, 0],
    ["2026-12-27", 36000, 27000, 9000, 1000, 8000],
  ],
);
// Existing SQLite database survives schema upgrades and process reopen.
const file = "./ledger-persistence-test.db";
const fs = await import("node:fs");
fs.rmSync(file, { force: true });
const adapt = (a) => {
  a.execSync = a.exec.bind(a);
  a.runSync = (s, ...v) => a.prepare(s).run(...v);
  a.getAllSync = (s, ...v) => a.prepare(s).all(...v);
  return a;
};
let old = adapt(new DatabaseSync(file));
old.exec(
  "CREATE TABLE products(code TEXT PRIMARY KEY,name TEXT NOT NULL,price INTEGER,cost INTEGER,stock INTEGER CHECK(stock>=0)); CREATE TABLE sales(id TEXT PRIMARY KEY,time INTEGER,receipt TEXT NOT NULL)",
);
old.runSync(
  "INSERT INTO products VALUES(?,?,?,?,?)",
  "001",
  "Suv",
  12000,
  9000,
  50,
);
old.runSync("INSERT INTO sales VALUES(?,?,?)", r.id, r.time, JSON.stringify(r));
initialize(old);
addExpense(old, "e", "Ijara", 1000);
old.close();
old = adapt(new DatabaseSync(file));
initialize(old);
assert.equal(products(old)[0].stock, 50);
assert.equal(old.getAllSync("select * from sales").length, 1);
assert.equal(expenses(old)[0].amount, 1000);
old.close();
fs.rmSync(file, { force: true });
console.log(
  "OK: archive, stock receipt, settings, Tashkent daily reports, expenses and migration persistence",
);
const { movements, writeOff, editProduct } = await import("./ledger.ts");
const { csv, reportsCsv, stockCsv, movementsCsv } =
  await import("./export-format.ts");
// A partial write-off never becomes a sale, and its cost is a separate loss.
const beforeSales = db.getAllSync("select * from sales").length;
const beforeStock = products(db).find((p) => p.code === "001").stock;
assert.throws(() =>
  writeOff(db, "too-many", "001", beforeStock + 1, "Buzilgan"),
);
assert.throws(() => writeOff(db, "empty-reason", "001", 1, " "));
assert.throws(() =>
  writeOff(db, "partial-archive", "001", 1, "Yo‘qolgan", true),
);
writeOff(db, "loss-1", "001", 2, "Buzilgan");
assert.equal(products(db).find((p) => p.code === "001").stock, beforeStock - 2);
assert.throws(() => writeOff(db, "loss-1", "001", 1, "Takror"));
assert.equal(products(db).find((p) => p.code === "001").stock, beforeStock - 2);
assert.equal(db.getAllSync("select * from sales").length, beforeSales);
const loss = movements(db).find((m) => m.operation_id === "writeoff:loss-1");
assert.deepEqual(
  [
    loss.quantity,
    loss.before_stock,
    loss.after_stock,
    loss.unit_cost,
    loss.reason,
  ],
  [-2, beforeStock, beforeStock - 2, 9000, "Buzilgan"],
);
const reportWithLoss = dailyReports(
  [{ ...r, time: dayOne }],
  [],
  [{ id: "test", time: dayOne, name: "Elektr", amount: 1000 }],
  "2026-12-27",
  [{ ...loss, time: dayOne }],
);
assert.deepEqual(
  [reportWithLoss[0].gross, reportWithLoss[0].loss, reportWithLoss[0].net],
  [9000, 18000, -10000],
);
const bread = products(db).find((p) => p.code === "002");
writeOff(db, "all", "002", bread.stock, "Muddati o‘tgan", true);
assert.ok(!products(db).some((p) => p.code === "002"));
assert.ok(archivedProducts(db).some((p) => p.code === "002" && p.stock === 0));
assert.throws(() => sell(db, "archived-sale", { "002": 1 }, 5000));
restoreProduct(db, "002");
editProduct(db, "002", { name: "Yangi non", price: 7000, cost: 5000 });
restock(db, "002", 4, "restock-1");
assert.throws(() => restock(db, "002", 4, "restock-1"));
assert.equal(products(db).find((p) => p.code === "002").stock, 4);
assert.throws(() =>
  editProduct(db, "002", { name: "Bad", price: 8000, cost: 6000 }),
);
assert.equal(products(db).find((p) => p.code === "002").price, 7000);
assert.equal(
  JSON.parse(
    db.getAllSync("SELECT receipt FROM sales WHERE id='non-sale'")[0].receipt,
  ).lines[0].price,
  5000,
);
const breadMoves = movements(db).filter((m) => m.code === "002");
for (let i = 0; i < breadMoves.length - 1; i++)
  assert.equal(breadMoves[i].before_stock, breadMoves[i + 1].after_stock);
assert.ok(movements(db).some((m) => m.kind === "sale"));
assert.ok(movements(db).some((m) => m.kind === "return"));
assert.ok(movements(db).some((m) => m.kind === "edit"));
const moveCount = movements(db).length;
initialize(db);
assert.equal(movements(db).length, moveCount);
assert.ok(
  csv([["=1+1", "A,B", 'A"B', -3]]).includes('"\'=1+1","A,B","A""B","-3"'),
);
assert.ok(reportsCsv(reportWithLoss).includes("18000"));
assert.ok(stockCsv(products(db), archivedProducts(db)).includes("Yangi non"));
assert.ok(movementsCsv(movements(db)).includes("Buzilgan"));
console.log(
  "OK: write-off, archive, loss accounting, stock audit, price history, CSV safety, duplicate protection",
);
const { boundedJob, ensureJobActive, PrintTimeoutError } =
  await import("./print-job.ts");
const { createReceiptPdf } = await import("./receipt-pdf.ts");
const { PDFDocument } = await import("pdf-lib");
const pdf = await createReceiptPdf(
  { ...r, lines: [{ ...r.lines[0], name: "Oʻzbek noni — Молоко" }] },
  58,
);
assert.equal(Buffer.from(pdf.slice(0, 5)).toString(), "%PDF-");
const pdfDocument = await PDFDocument.load(pdf);
assert.equal(pdfDocument.getPageCount(), 1);
assert.ok(
  Math.abs(pdfDocument.getPage(0).getWidth() - (58 * 72) / 25.4) < 0.01,
);
const longPdf = await createReceiptPdf(
  {
    ...r,
    lines: Array.from({ length: 90 }, (_, i) => ({
      ...r.lines[0],
      name: "Mahsulot " + i,
    })),
  },
  80,
);
assert.ok((await PDFDocument.load(longPdf)).getPageCount() > 1);
assert.equal(await boundedJob(async () => 42, 100), 42);
let timeoutSignal;
await assert.rejects(
  boundedJob((signal) => {
    timeoutSignal = signal;
    return new Promise(() => {});
  }, 10),
  PrintTimeoutError,
);
assert.ok(timeoutSignal.aborted);
let opened = false;
const late = new AbortController();
const lateJob = boundedJob(
  async (signal) => {
    await new Promise((ok) => setTimeout(ok, 30));
    ensureJobActive(signal);
    opened = true;
  },
  10,
  late,
);
await assert.rejects(lateJob, PrintTimeoutError);
await new Promise((ok) => setTimeout(ok, 40));
assert.equal(opened, false);
const canceled = new AbortController();
const cancelledJob = boundedJob(
  async () => new Promise(() => {}),
  1000,
  canceled,
);
canceled.abort();
await assert.rejects(cancelledJob, /bekor qilindi/);
assert.equal(await boundedJob(async () => "next sale", 100), "next sale");
console.log(
  "OK: 58/80mm PDF, Unicode, multi-page receipt, print timeout and cancellation",
);

// 0.7: stock expiry is a separate date-group ledger, including legacy unknown stock.
const { expiryBatches, assignExpiry } = await import("./ledger.ts");
const { expiryDate, expiryStatus, expiryDays, offsetDate } =
  await import("./expiry.ts");
const { dashboardData } = await import("./dashboard.ts");
const { receiptRows } = await import("./receipt-pdf.ts");
assert.throws(() => expiryDate("2026-02-29"));
assert.throws(() => expiryDate("2026-04-31"));
assert.equal(expiryDate(" 2028-02-29 "), "2028-02-29");
assert.equal(expiryDays("2026-12-31", "2026-12-31"), 0);
assert.equal(expiryStatus("2027-01-07", "2026-12-31"), "soon");
assert.equal(expiryStatus("2027-01-08", "2026-12-31"), "ok");
assert.equal(expiryStatus("2026-12-30", "2026-12-31"), "expired");
assert.equal(expiryStatus("", "2026-12-31"), "unknown");
const today07 = storeDate(Date.now());
const soon07 = offsetDate(today07, 3),
  later07 = offsetDate(today07, 30),
  past07 = offsetDate(today07, -1);
const db07 = adapt(new DatabaseSync(":memory:"));
db07.exec(
  "CREATE TABLE products(code TEXT PRIMARY KEY,name TEXT NOT NULL,price INTEGER,cost INTEGER,stock INTEGER CHECK(stock>=0)); INSERT INTO products VALUES('1','Sut',10000,5000,12);",
);
initialize(db07);
initialize(db07);
const batches07 = () =>
  expiryBatches(db07).map((b) => [b.code, b.date, b.quantity]);
assert.deepEqual(batches07(), [["1", "", 12]]);
assignExpiry(db07, "1", "", soon07, 4);
assignExpiry(db07, "1", "", later07, 5);
assert.deepEqual(batches07(), [
  ["1", soon07, 4],
  ["1", later07, 5],
  ["1", "", 3],
]);
assert.throws(() => assignExpiry(db07, "1", "", past07, 4));
assert.throws(() => assignExpiry(db07, "1", "", "", 4));
restock(db07, "1", 2, "restock-1", past07);
assert.throws(() => sell(db07, "expired-sale", { 1: 1 }, 10000));
assert.equal(products(db07)[0].stock, 14);
assert.throws(() =>
  writeOff(db07, "remove-invalid", "1", 3, "Expiry", false, past07),
);
writeOff(db07, "remove-expired", "1", 2, "Muddati o‘tgan", false, past07);
assert.equal(products(db07)[0].stock, 12);
const paid07 = sell(db07, "fefo-sale", { 1: 6 }, 60000);
assert.equal(paid07.total, 60000);
assert.deepEqual(batches07(), [
  ["1", later07, 3],
  ["1", "", 3],
]);
assert.throws(() => sell(db07, "fefo-sale", { 1: 1 }, 10000));
assert.deepEqual(batches07(), [
  ["1", later07, 3],
  ["1", "", 3],
]);
refund(db07, "return-1", "fefo-sale", "1", 2, soon07);
assert.deepEqual(batches07(), [
  ["1", soon07, 2],
  ["1", later07, 3],
  ["1", "", 3],
]);
restock(db07, "1", 1, "restock-new", later07);
assert.throws(() => restock(db07, "1", 1, "restock-new", later07));
assert.equal(products(db07)[0].stock, 9);
assert.equal(
  batches07().reduce((n, b) => n + b[2], 0),
  9,
);
writeOff(db07, "clear-all", "1", 9, "Ombor tozalandi", true);
assert.deepEqual(batches07(), []);
assert.equal(products(db07).length, 0);
assert.throws(() =>
  add(
    db07,
    { code: "2", name: "Yogurt", stock: 5, cost: 2000, price: 3000 },
    "2026-02-31",
  ),
);
add(
  db07,
  { code: "2", name: "Yogurt", stock: 5, cost: 2000, price: 3000 },
  soon07,
);
assert.deepEqual(batches07(), [["2", soon07, 5]]);
initialize(db07);
assert.deepEqual(batches07(), [["2", soon07, 5]]);
db07.close();
const d07 = dailyReports(
  [
    { ...r, time: dayOne },
    { ...r, time: dayTwo },
  ],
  [{ ...nonRefund, time: dayTwo }],
  [{ id: "x", name: "Elektr", amount: 1000, time: dayTwo }],
  "2026-12-28",
);
const dash07 = dashboardData(d07, "2026-12-28", 1);
assert.deepEqual(
  [
    dash07.revenue,
    dash07.profit,
    dash07.count,
    dash07.difference,
    dash07.weekTotal,
  ],
  [31000, 7000, 1, -5000, 67000],
);
assert.equal(dash07.week.length, 7);
assert.equal(dashboardData(d07, "2026-12-28", 7).revenue, 67000);
assert.equal(dashboardData([], "2026-12-28", 30).changePercent, null);
assert.ok(
  receiptRows({ ...r, test: true }).some(
    (row) => row.kind === "text" && row.text.includes("SINOV CHEKI"),
  ),
);
console.log(
  "OK: expiry migration, separated batches, date validation, expired-sale guard, FEFO, refund, write-off, dashboard and test receipt",
);

// 0.8: exact GTIN lookup, isolated catalog cache, offline user-photo persistence.
const {
  gtin,
  validatePhoto,
  initializeCatalog,
  localPhoto,
  setProductPhoto,
  catalogPhoto,
  setCatalogPhoto,
  displayedPhoto,
  catalogImageUrl,
} = await import("./photo-store.ts");
const { base64Bytes, catalogProductImage, fetchCatalogPhoto } =
  await import("./catalog-service.ts");
const code08 = "3017620422003";
assert.equal(gtin(code08), "03017620422003");
assert.equal(gtin("001"), undefined);
assert.equal(gtin("3017620422004"), undefined);
assert.equal(gtin("00000000"), undefined);
const png08 =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=";
assert.equal(validatePhoto(png08), png08);
assert.throws(() => validatePhoto("data:text/html;base64,eA=="));
assert.throws(() => validatePhoto("data:image/jpeg;base64,eA=="));
const url08 =
  "https://images.openfoodfacts.org/images/products/301/762/042/2003/front_en.1.200.jpg";
assert.equal(catalogImageUrl(url08), url08);
assert.equal(catalogImageUrl("https://evil.test/" + url08), undefined);
assert.equal(
  catalogImageUrl(
    "https://images.openfoodfacts.org/images/products/../evil.jpg",
  ),
  undefined,
);
assert.equal(
  catalogProductImage(code08, {
    status: 1,
    product: { code: code08, image_front_small_url: url08 },
  }),
  url08,
);
assert.equal(
  catalogProductImage(code08, {
    status: 1,
    product: { code: "4006381333931", image_front_small_url: url08 },
  }),
  undefined,
);
assert.equal(base64Bytes(new Uint8Array([255, 216, 255, 0])), "/9j/AA==");
const cache08 = adapt(new DatabaseSync(":memory:"));
initializeCatalog(cache08);
const file08 = "./photo-persistence-test.db";
fs.rmSync(file08, { force: true });
let shop08 = adapt(new DatabaseSync(file08));
initialize(shop08);
const prod08 = {
  code: code08,
  name: "Mahsulot",
  stock: 4,
  cost: 2000,
  price: 3000,
};
assert.throws(() => add(shop08, prod08, "", "invalid photo"));
assert.equal(products(shop08).length, 0);
add(shop08, prod08, "", png08);
setCatalogPhoto(cache08, code08, png08, url08);
assert.equal(displayedPhoto(shop08, cache08, code08).source, "own");
shop08.close();
shop08 = adapt(new DatabaseSync(file08));
initialize(shop08);
assert.equal(localPhoto(shop08, code08).data, png08);
assert.equal(products(shop08)[0].stock, 4);
setProductPhoto(shop08, code08, null);
assert.equal(displayedPhoto(shop08, cache08, code08).source, "off");
setProductPhoto(shop08, code08, null, true);
assert.equal(displayedPhoto(shop08, cache08, code08), undefined);
assert.ok(catalogPhoto(cache08, code08));
assert.equal(
  shop08
    .prepare("SELECT count(*) n FROM sqlite_master WHERE name='catalog_images'")
    .get().n,
  0,
);
assert.throws(() => setProductPhoto(shop08, "999", png08));
sell(shop08, "photo-sale", { [code08]: 1 }, 3000);
assert.equal(products(shop08)[0].stock, 3);
assert.equal(localPhoto(shop08, code08).hide_catalog, 1);
shop08.close();
cache08.close();
fs.rmSync(file08, { force: true });
let calls08 = [];
const fakeFetch08 = async (url, options) => {
  calls08.push([url, options]);
  return calls08.length === 1
    ? new Response(
        JSON.stringify({
          status: 1,
          product: { code: code08, image_front_small_url: url08 },
        }),
        { status: 200 },
      )
    : new Response(Buffer.from(png08.split(",")[1], "base64"), { status: 200 });
};
const result08 = await fetchCatalogPhoto(
  code08,
  new AbortController().signal,
  fakeFetch08,
);
assert.equal(result08.data, png08);
assert.equal(calls08.length, 2);
assert.ok(
  calls08[0][0].includes(code08) &&
    calls08[0][1].headers["User-Agent"].includes("BIRKASSA"),
);
assert.equal(
  await fetchCatalogPhoto("001", new AbortController().signal, () => {
    throw Error("No network for local code");
  }),
  undefined,
);
console.log(
  "OK: GTIN, source restrictions, offline image persistence, photo override/hide, catalog isolation, mocked online lookup",
);

// 0.9: local store identifiers are UUID-only, data is isolated, offline grant is bounded.
const { storeDatabaseName, accessDeadline, offlineLimitMs } =
  await import("./account-types.ts");
const { secureSessionStorage } = await import("./secure-storage.ts");
const idA = "11111111-1111-4111-8111-111111111111",
  idB = "22222222-2222-4222-8222-222222222222";
assert.notEqual(storeDatabaseName(idA), storeDatabaseName(idB));
assert.throws(() => storeDatabaseName("../tezkassa.db"));
const otherDb = new DatabaseSync(":memory:");
otherDb.execSync = otherDb.exec.bind(otherDb);
otherDb.runSync = (s, ...a) => otherDb.prepare(s).run(...a);
otherDb.getAllSync = (s, ...a) => otherDb.prepare(s).all(...a);
initialize(otherDb);
assert.equal(products(otherDb).length, 0);
assert.equal(otherDb.prepare("select count(*) n from sales").get().n, 0);
assert.equal(
  accessDeadline(
    {
      server_time: "2026-12-28T00:00:00Z",
      valid_until: "2026-12-29T00:00:00Z",
    },
    1000,
  ),
  1000 + offlineLimitMs,
);
assert.equal(
  accessDeadline(
    {
      server_time: "2026-12-28T00:00:00Z",
      valid_until: "2026-12-28T01:00:00Z",
    },
    1000,
  ),
  3601000,
);
const kv = new Map();
let generation = 0,
  fail = false;
const secure = secureSessionStorage(
  {
    getItemAsync: async (k) => kv.get(k) ?? null,
    setItemAsync: async (k, v) => {
      if (fail && k.includes(".2.1")) throw Error("write failed");
      kv.set(k, v);
    },
    deleteItemAsync: async (k) => {
      kv.delete(k);
    },
  },
  () => String(++generation),
);
const large = "🔐".repeat(1500);
await secure.setItem("session", large);
assert.equal(await secure.getItem("session"), large);
fail = true;
await assert.rejects(secure.setItem("session", large + "new"));
assert.equal(await secure.getItem("session"), large);
fail = false;
await secure.setItem("session", "new");
assert.equal(await secure.getItem("session"), "new");
await secure.removeItem("session");
assert.equal(await secure.getItem("session"), null);
assert.equal(kv.size, 0);
// Re-create the adapter to model a process restart with unchanged SecureStore.
const restarted = secureSessionStorage(
  {
    getItemAsync: async (key) => kv.get(key) ?? null,
    setItemAsync: async (key, value) => {
      kv.set(key, value);
    },
    deleteItemAsync: async (key) => {
      kv.delete(key);
    },
  },
  () => String(++generation),
);
await secure.setItem("session", large);
assert.equal(await restarted.getItem("session"), large);
const pointer = JSON.parse(kv.get("tk09.session"));
kv.delete("tk09.session." + pointer.g + ".0");
await assert.rejects(restarted.getItem("session"), /incomplete/);
await restarted.removeItem("session");
assert.equal(await restarted.getItem("session"), null);
console.log(
  "OK: isolated local databases, bounded offline access, atomic secure session storage",
);

// 1.0: quantities are stored as integer pieces, grams, millilitres or millimetres.
{
  const {
    parseQty,
    qty,
    amount,
    gross,
    scanCode,
    findCode,
    popular,
    stockText,
  } = await import("./units.ts");
  const { receiptRows } = await import("./receipt-pdf.ts");
  const shop = adapt(new DatabaseSync(":memory:"));
  initialize(shop);
  const fruit = {
    code: "0000012345678901234567",
    internal: 1,
    name: "Olma",
    unit: "kg",
    cost: 9000,
    price: 12000,
    stock: 20000,
  };
  const cola = {
    code: code08,
    name: "Kola",
    unit: "dona",
    cost: 9000,
    price: 12000,
    stock: 60,
    packSize: 6,
    packKind: "blok",
    packCode: "666666",
    packPrice: 68000,
  };
  add(shop, fruit, "", png08);
  add(shop, cola);
  initialize(shop);
  assert.equal(localPhoto(shop, fruit.code).data, png08);
  assert.equal(parseQty(fruit, "0,5"), 500);
  assert.equal(parseQty({ unit: "l" }, "1.125"), 1125);
  assert.equal(parseQty({ unit: "m" }, "0.001"), 1);
  for (const bad of ["1.0012", "-3", "1e3", "NaN", ""])
    assert.throws(() => parseQty(fruit, bad));
  assert.throws(() => parseQty(cola, "0.5"));
  assert.equal(qty(fruit, 250), "0,25 kg");
  assert.equal(amount(fruit, 500, 12000), 6000);
  assert.equal(inventorySummary(products(shop)).cost, 720000);
  assert.equal(stockText(products(shop)), "60 dona · 20 kg");
  assert.equal(scanCode("https://example.com", "qr"), "");
  assert.equal(scanCode("TEZKASSA:receipt", "qr"), "");
  assert.equal(scanCode("123", "datamatrix"), "");
  assert.equal(
    scanCode("https://id.gs1.org/01/03017620422003/21/XYZ", "qr"),
    "03017620422003",
  );
  assert.equal(
    findCode(products(shop), scanCode("]d2010301762042200321XYZ", "datamatrix"))
      .code,
    cola.code,
  );
  assert.equal(findCode(products(shop), cola.packCode).code, cola.code);
  assert.throws(() => add(shop, { ...fruit, code: "666666" }));
  assert.throws(() =>
    add(shop, { ...cola, code: "333", packCode: fruit.code }),
  );
  assert.throws(() =>
    add(shop, { ...cola, code: "03017620422003", packCode: "777" }),
  );
  assert.throws(() =>
    sell(shop, "oversell", { [cola.code]: 6 }, 999999, 0, { [cola.code]: 2 }),
  );
  let basket = changeQuantity(emptyCheckout("pack-test"), cola, 6, 1);
  basket = changeQuantity(basket, cola, 1);
  basket = changeQuantity(basket, fruit, 500);
  assert.equal(gross(cola, 7, 1), 80000);
  const sale = sell(shop, basket.id, basket.basket, 100000, 1001, basket.packs);
  assert.equal(sale.total, 84999);
  assert.equal(sale.profit, 17499);
  assert.equal(findCode(products(shop), fruit.code).stock, 19500);
  assert.equal(findCode(products(shop), cola.code).stock, 53);
  assert.ok(receiptRows(sale).some((row) => row.text?.includes("0,5 kg")));
  assert.ok(receiptHtml(sale).includes("1 blok (6 dona)"));
  assert.equal(popular(products(shop), [sale], [])[0].code, cola.code);
  const ret = [
    refund(shop, "r1", sale.id, fruit.code, 123),
    refund(shop, "r2", sale.id, fruit.code, 377),
    refund(shop, "r3", sale.id, cola.code, 3),
    refund(shop, "r4", sale.id, cola.code, 4),
  ];
  assert.equal(
    ret.reduce((a, b) => a + b.amount, 0),
    sale.total,
  );
  assert.equal(
    ret.reduce((a, b) => a + b.profit, 0),
    sale.profit,
  );
  assert.equal(findCode(products(shop), fruit.code).stock, 20000);
  assert.throws(() => refund(shop, "r5", sale.id, fruit.code, 1));
  writeOff(shop, "w1", fruit.code, 250, "Yo‘qotish");
  assert.equal(
    dailyReports([], [], [], storeDate(Date.now()), movements(shop))[0].loss,
    2250,
  );
  restock(shop, fruit.code, 250, "r6");
  assert.equal(findCode(products(shop), fruit.code).stock, 20000);
  editProduct(shop, cola.code, {
    name: cola.name,
    price: 12000,
    cost: 9000,
    pack: { packKind: "quti", packCode: "55", packPrice: 110000, packSize: 10 },
  });
  assert.equal(findCode(products(shop), "55").packSize, 10);
  assert.equal(findCode(products(shop), "666666"), undefined);
  assert.equal(gross(sale.lines.find((l) => l.code === cola.code)), 80000);
  shop.close();
  console.log(
    "OK: fractional quantities, photos, mixed pack pricing, proportional refunds, low stock, GS1 scans and history",
  );
}
{
  const { createLabelPdf } = await import("./receipt-pdf.ts");
  const { scanCode, labelPayload } = await import("./units.ts");
  const testItem = {
    name: "Tandir non",
    unit: "dona",
    code: "00000000001234567890",
    price: 4000,
    stock: 2,
    cost: 3000,
  };
  assert.equal(scanCode(labelPayload(testItem), "qr"), testItem.code);
  assert.equal(
    scanCode("https://malformed.invalid/01/03017620422003", "qr"),
    "",
  );
  for (const width of [58, 80])
    assert.ok((await createLabelPdf(testItem, width)).length > 500);
  console.log("OK: 58/80 mm QR label PDF and item scan round trip");
}

{
  const {
    getReceiptBrand,
    saveReceiptBrand,
    receiptWithBrand,
    receiptTitle,
    validateLogo,
  } = await import("./receipt-brand.ts");
  const { PDFName } = await import("pdf-lib");
  const shop = new DatabaseSync(":memory:");
  const other = new DatabaseSync(":memory:");
  for (const db of [shop, other]) {
    db.execSync = db.exec.bind(db);
    db.runSync = (s, ...args) => db.prepare(s).run(...args);
    db.getAllSync = (s, ...args) => db.prepare(s).all(...args);
    initialize(db);
    add(db, { code: "01", name: "Suv", price: 5000, cost: 3000, stock: 10 });
  }
  const logo =
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=";
  assert.deepEqual(getReceiptBrand(shop, "Baraka Market"), {
    name: "Baraka Market",
  });
  assert.throws(() => saveReceiptBrand(shop, "  ", logo));
  assert.throws(() => validateLogo("data:image/svg+xml;base64,AAAA"));
  const brand = saveReceiptBrand(shop, "  Baraka & Market  ", logo);
  assert.equal(
    saveReceiptBrand(shop, "Baraka & Market", logo).logoId,
    brand.logoId,
  );
  const sale = sell(shop, "brand1", { "01": 1 }, 5000, 0, {}, "Baraka Market");
  assert.equal(sale.brand.name, "Baraka & Market");
  assert.equal(sale.brandLogo, undefined);
  assert.ok(
    !shop
      .prepare("SELECT receipt FROM sales WHERE id='brand1'")
      .get()
      .receipt.includes(logo),
  );
  saveReceiptBrand(shop, "Yangi Market");
  const old = receiptWithBrand(
    shop,
    JSON.parse(
      shop.prepare("SELECT receipt FROM sales WHERE id='brand1'").get().receipt,
    ),
    "Baraka",
  );
  assert.equal(receiptTitle(old), "Baraka & Market");
  assert.equal(old.brandLogo, logo);
  assert.equal(
    receiptWithBrand(shop, sell(shop, "brand2", { "01": 1 }, 5000), "Baraka")
      .brandLogo,
    undefined,
  );
  const unrelated = receiptWithBrand(
    other,
    sell(other, "other", { "01": 1 }, 5000, 0, {}, "Ikkinchi do‘kon"),
  );
  assert.equal(receiptTitle(unrelated), "Ikkinchi do‘kon");
  assert.equal(unrelated.brandLogo, undefined);
  assert.equal(
    receiptTitle(
      receiptWithBrand(shop, { ...r, brand: undefined }, "Eski do‘kon"),
    ),
    "Eski do‘kon",
  );
  assert.ok(receiptHtml(old).includes("Baraka &amp; Market"));
  assert.ok(receiptHtml(old).includes(logo));
  for (const mm of [58, 80]) {
    const pd = await PDFDocument.load(await createReceiptPdf(old, mm));
    assert.equal(pd.getPageCount(), 1);
    const images = pd.getPage(0).node.Resources().lookup(PDFName.of("XObject"));
    assert.ok(images && images.keys().length > 0);
  }
  initialize(shop);
  assert.equal(shop.prepare("SELECT count(*) n FROM receipt_logos").get().n, 1);
  assert.equal(receiptWithBrand(shop, sale).brandLogo, logo);
  console.log(
    "OK: shop receipt name, unique logo, immutable old receipts, store isolation, HTML and 58/80 mm PDF logo",
  );
}

const { continuousScanner } = await import("./scan-gate.ts");
const gate = continuousScanner();
assert.equal(gate.accept("100", 0), true);
assert.equal(gate.accept("100", 500), false);
assert.equal(gate.accept("200", 501), true);
assert.equal(gate.accept("100", 800), false);
assert.equal(gate.accept("200", 900), false);
assert.equal(gate.accept("100", 1500), false);
assert.equal(gate.accept("100", 2000), false);
assert.equal(gate.accept("100", 3900), true);
gate.reset();
assert.equal(gate.accept("100", 3901), true);
const { restoreSession } = await import("./session-restore.ts");
const sessionResult = { user: { id: "user" } };
assert.deepEqual(
  await restoreSession(
    async () => ({ data: { session: sessionResult }, error: null }),
    async () => "stored",
  ),
  { session: sessionResult, retry: false },
);
assert.deepEqual(
  await restoreSession(
    async () => ({ data: { session: null }, error: new Error("network") }),
    async () => "stored",
  ),
  { session: null, retry: true },
);
assert.deepEqual(
  await restoreSession(
    async () => ({ data: { session: null }, error: new Error("revoked") }),
    async () => null,
  ),
  { session: null, retry: false },
);
assert.deepEqual(
  await restoreSession(
    async () => {
      throw Error("storage");
    },
    async () => null,
  ),
  { session: null, retry: true },
);
assert.deepEqual(
  await restoreSession(
    async () => ({ data: { session: null }, error: null }),
    async () => null,
  ),
  { session: null, retry: false },
);
console.log(
  "OK: continuous scanning, duplicate suppression, persistent-session recovery",
);

const { parseAiRows, csvRows, validateRow } = await import("./intake-core.ts");
const drafts=parseAiRows({items:[{name:"Cola 1 L",quantity:6,cost:null,price:1234,code:"fake",box:{x:0,y:0,w:100,h:200}},{name:"",quantity:9},{name:"Fanta",quantity:-1,cost:2.5,box:{x:999,y:0,w:100,h:200}}]});
assert.equal(drafts.length,2);assert.equal(drafts[0].code,"");assert.equal(drafts[0].price,"");assert.equal(drafts[0].quantity,"6");assert.equal(drafts[1].quantity,"");assert.equal(drafts[1].box,undefined);
const row=csvRows('kod,nom,son,kelish,sotish\n"01234567","Cola, 1 L",6,,12000')[0];
assert.equal(row.code,"01234567");assert.equal(row.name,"Cola, 1 L");assert.equal(validateRow(row,[],[]).cost,undefined);
assert.throws(()=>validateRow(row,[],[row.code]));
assert.throws(()=>validateRow({...row,price:""},[],[]));
const {xlsxRows}=await import("./intake-file.ts");
const {zipSync,strToU8}=await import("fflate");
const sheet='<worksheet><sheetData><row>'+["kod","nom","son","kelish","sotish"].map((x,i)=>'<c r="'+String.fromCharCode(65+i)+'1" t="inlineStr"><is><t>'+x+'</t></is></c>').join("")+'</row><row><c r="A2" t="inlineStr"><is><t>01234567</t></is></c><c r="B2" t="inlineStr"><is><t>Fanta</t></is></c><c r="C2"><v>6</v></c><c r="E2"><v>12000</v></c></row></sheetData></worksheet>';
assert.equal(xlsxRows(zipSync({"xl/worksheets/sheet1.xml":strToU8(sheet)}))[0].code,"01234567");
const intakeDb=new DatabaseSync(":memory:");
intakeDb.execSync=intakeDb.exec.bind(intakeDb);intakeDb.runSync=(s,...a)=>intakeDb.prepare(s).run(...a);intakeDb.getAllSync=(s,...a)=>intakeDb.prepare(s).all(...a);
initialize(intakeDb);
add(intakeDb,{code:"01234567",name:"Fanta",price:12000,cost:0,stock:6,costPending:1});
assert.equal(products(intakeDb)[0].costPending,1);
const intakeReceipt=sell(intakeDb,"ai-test",{"01234567":1},12000);
assert.equal(intakeReceipt.lines[0].costPending,1);
const reportModule=await import("./daily-report.ts");
assert.equal(reportModule.dailyReports([intakeReceipt],[],[])[0].incomplete,true);
assert.equal(reportModule.inventorySummary(products(intakeDb)).incomplete,true);
const intakeLedger=await import("./ledger.ts");
intakeLedger.editProduct(intakeDb,"01234567",{name:"Fanta",price:12000,cost:8000});
assert.equal(products(intakeDb)[0].costPending,0);
assert.equal(reportModule.dailyReports([intakeReceipt],[],[])[0].incomplete,true);
console.log("OK: AI draft safety, code binding, CSV/XLSX import, pending cost and historical receipt");
