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
