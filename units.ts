import { gtin } from "./photo-store.ts";
import type { Product, Receipt, Refund } from "./ledger";
export type Unit = "dona" | "kg" | "l" | "m";
export type Pack = "blok" | "quti";
export type Measure = {
  unit?: Unit;
  packSize?: number;
  packCode?: string;
  packPrice?: number;
  packKind?: Pack;
  packs?: number;
  internal?: number;
};
export const scale = (p: Measure) => (p.unit && p.unit !== "dona" ? 1000 : 1);
export const decimal = (p: Measure, n: number) =>
  String(n / scale(p)).replace(".", ",");
export const qty = (p: Measure, n: number) =>
  decimal(p, n) + " " + (p.unit || "dona");
export const low = (p: Product) => p.stock > 0 && p.stock <= 5 * scale(p);
export function parseQty(p: Measure, s: string) {
  const v = s.trim().replace(",", ".");
  if (!(scale(p) === 1 ? /^\d+$/ : /^\d+(\.\d{1,3})?$/).test(v))
    throw Error(
      scale(p) === 1
        ? "Butun dona kiriting"
        : "Miqdorni 0,001 aniqlikda kiriting",
    );
  const [whole, f = ""] = v.split(".");
  const q = Number(whole) * scale(p) + Number(f.padEnd(3, "0"));
  if (!Number.isSafeInteger(q)) throw Error("Miqdor juda katta");
  return q;
}
export function safeQty(p: Measure, s: string) {
  try {
    return parseQty(p, s);
  } catch {
    return NaN;
  }
}
export function amount(p: Measure, n: number, price: number) {
  const a = n * price;
  if (!Number.isSafeInteger(a)) throw Error("Summa juda katta");
  return Math.round(a / scale(p));
}
export function gross(p: Product, n = p.stock, packs = p.packs || 0) {
  if (
    !Number.isSafeInteger(packs) ||
    packs < 0 ||
    (packs && (!p.packSize || !p.packPrice || packs * p.packSize > n))
  )
    throw Error("O‘ram miqdorini tekshiring");
  const result =
    amount(p, n - packs * (p.packSize || 0), p.price) +
    packs * (p.packPrice || 0);
  if (!Number.isSafeInteger(result)) throw Error("Summa juda katta");
  return result;
}
export function detail(p: Product, n = p.stock, k = p.packs || 0) {
  if (!k)
    return (
      qty(p, n) + " × " + p.price.toLocaleString("en-US").replace(/,/g, " ")
    );
  const loose = n - k * p.packSize!;
  return (
    k +
    " " +
    p.packKind +
    " (" +
    p.packSize +
    " dona) × " +
    p.packPrice +
    (loose ? " + " + loose + " dona × " + p.price : "")
  );
}
export function stockText(items: Product[]) {
  const totals = new Map<Unit, number>();
  for (const p of items) {
    const u = p.unit || "dona";
    totals.set(u, (totals.get(u) || 0) + p.stock);
  }
  return (
    [...totals].map(([unit, n]) => qty({ unit }, n)).join(" · ") || "0 dona"
  );
}
export function scanCode(raw: string, type: string) {
  let s = raw.trim().replace(/^\](d2|C1|Q3)/, "");
  const local = s.match(/^TK-ITEM:(\d{1,32})$/);
  if (local && type === "qr") return local[1];
  const match =
    s.match(/^\(01\)(\d{14})(?:\(|$)/) ??
    s.match(/^01(\d{14})(?:\x1d|21|17|10|11|30|37|$)/) ??
    s.match(/^https:\/\/id\.gs1\.org\/01\/(\d{14})(?:[/?#]|$)/i);
  if (match) return gtin(match[1]) ? match[1] : "";
  if (!/^\d{1,32}$/.test(s)) return "";
  if (type === "qr" || type === "datamatrix") return gtin(s) ? s : "";
  return s;
}
export function sameCode(a: string, b: string) {
  return !!a && !!b && (a === b || (!!gtin(a) && gtin(a) === gtin(b)));
}
export function findCode(items: Product[], code: string) {
  return items.find(
    (p) => sameCode(p.code, code) || sameCode(p.packCode || "", code),
  );
}
export function popular(items: Product[], sales: Receipt[], returns: Refund[]) {
  const counts = new Map<string, number>();
  for (const r of sales)
    for (const p of r.lines)
      counts.set(p.code, (counts.get(p.code) || 0) + p.stock);
  for (const r of returns)
    counts.set(r.code, (counts.get(r.code) || 0) - r.quantity);
  const score = (p: Product) => (counts.get(p.code) || 0) / scale(p);
  return items
    .filter((p) => p.stock > 0)
    .sort(
      (a, b) => (b.favorite || 0) - (a.favorite || 0) || score(b) - score(a),
    )
    .slice(0, 8);
}

export function labelPayload(product: Product) {
  return "TK-ITEM:" + product.code;
}
