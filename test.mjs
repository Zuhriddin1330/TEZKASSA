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
