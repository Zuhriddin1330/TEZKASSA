import { amount, low, scale } from "./units.ts";
import type {
  Receipt,
  Refund,
  Expense,
  Product,
  StockMovement,
} from "./ledger";
export function storeDate(time: number) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tashkent",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(time);
  const value = (type: string) => parts.find((p) => p.type === type)?.value;
  return value("year") + "-" + value("month") + "-" + value("day");
}
export function dailyReports(
  sales: Receipt[],
  returns: Refund[],
  expenses: Expense[],
  today = storeDate(Date.now()),
  movements: StockMovement[] = [],
) {
  const records = new Map<
    string,
    {
      date: string;
      sales: Receipt[];
      returns: Refund[];
      expenses: Expense[];
      revenue: number;
      cost: number;
      gross: number;
      expense: number;
      net: number;
      loss: number;
    }
  >();
  function get(date: string) {
    if (!records.has(date))
      records.set(date, {
        date,
        sales: [],
        returns: [],
        expenses: [],
        revenue: 0,
        cost: 0,
        gross: 0,
        expense: 0,
        net: 0,
        loss: 0,
      });
    return records.get(date)!;
  }
  get(today);
  for (const r of sales) {
    const d = get(storeDate(r.time));
    d.sales.push(r);
    d.revenue += r.total;
    d.cost += r.total - r.profit;
  }
  for (const r of returns) {
    const d = get(storeDate(r.time));
    d.returns.push(r);
    d.revenue -= r.amount;
    d.cost -= r.amount - r.profit;
  }
  for (const e of expenses) {
    const d = get(storeDate(e.time));
    d.expenses.push(e);
    d.expense += e.amount;
  }
  for (const m of movements) {
    if (m.kind === "writeoff")
      get(storeDate(m.time)).loss += amount(m, -m.quantity, m.unit_cost);
  }
  for (const d of records.values()) {
    d.gross = d.revenue - d.cost;
    d.net = d.gross - d.expense - d.loss;
  }
  return [...records.values()].sort((a, b) => b.date.localeCompare(a.date));
}
export function inventorySummary(items: Product[]) {
  return {
    count: items.length,
    units: items.reduce((a, p) => a + p.stock / scale(p), 0),
    cost: items.reduce((a, p) => a + amount(p, p.stock, p.cost), 0),
    retail: items.reduce((a, p) => a + amount(p, p.stock, p.price), 0),
    empty: items.filter((p) => p.stock === 0),
    low: items.filter(low),
  };
}
