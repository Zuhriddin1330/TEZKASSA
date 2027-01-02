import { qty } from "./units.ts";
import type { Product, StockMovement } from "./ledger";
import type { dailyReports } from "./daily-report";
export function csv(rows: (string | number)[][]) {
  // Text starting with spreadsheet formula characters must remain text on import.
  const cell = (v: string | number) => {
    let t = String(v);
    if (typeof v === "string" && /^[\s]*[=+\-@\t\r]/.test(t)) t = "'" + t;
    return '"' + t.replace(/"/g, '""') + '"';
  };
  return (
    "\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n"
  );
}
export function reportsCsv(dates: ReturnType<typeof dailyReports>) {
  return csv([
    [
      "Sana",
      "Savdolar",
      "Tushum",
      "Tannarx",
      "Yalpi foyda",
      "Xarajat",
      "Ombor hisobdan chiqarish tannarxi",
      "Hisoblangan foyda",
    ],
    ...dates.map((r) => [
      r.date,
      r.sales.length,
      r.revenue,
      r.incomplete ? "Noma’lum" : r.cost,
      r.incomplete ? "Noma’lum" : r.gross,
      r.expense,
      r.incomplete ? "Noma’lum" : r.loss,
      r.incomplete ? "Noma’lum" : r.net,
    ]),
  ]);
}
export function stockCsv(items: Product[], archived: Product[]) {
  return csv([
    [
      "Shtrix-kod",
      "Mahsulot",
      "Qoldiq",
      "Kelish narxi",
      "Sotish narxi",
      "Holat",
    ],
    ...[
      ...items.map((p) => [p, "Faol"] as const),
      ...archived.map((p) => [p, "Arxiv"] as const),
    ].map(([p, status]) => [
      "'" + p.code,
      p.name,
      qty(p, p.stock),
      p.costPending ? "Noma’lum" : p.cost,
      p.price,
      status,
    ]),
  ]);
}
export function movementsCsv(items: StockMovement[]) {
  return csv([
    [
      "Sana ISO/UTC",
      "Shtrix-kod",
      "Mahsulot",
      "Amal",
      "O‘zgarish",
      "Avvalgi qoldiq",
      "Yangi qoldiq",
      "Tannarx",
      "Sabab",
    ],
    ...items.map((m) => [
      new Date(m.time).toISOString(),
      "'" + m.code,
      m.name,
      m.kind,
      qty(m, m.quantity),
      qty(m, m.before_stock),
      qty(m, m.after_stock),
      m.reason.includes("[COST_PENDING]") ? "Noma’lum" : m.unit_cost,
      m.reason,
    ]),
  ]);
}
