import type { dailyReports } from "./daily-report";
import { offsetDate } from "./expiry.ts";
type Daily = ReturnType<typeof dailyReports>[number];
export type DashboardPeriod = 1 | 7 | 30;
export function dashboardData(
  dates: Daily[],
  today: string,
  period: DashboardPeriod,
) {
  const map = new Map(dates.map((d) => [d.date, d]));
  function day(date: string) {
    const d = map.get(date);
    return {
      date,
      revenue: d?.revenue ?? 0,
      profit: d?.net ?? 0,
      incomplete: d?.incomplete ?? false,
      sales: d?.sales.length ?? 0,
    };
  }
  function range(firstOffset: number, length: number) {
    return Array.from({ length }, (_, i) =>
      day(offsetDate(today, firstOffset + i)),
    );
  }
  const current = range(1 - period, period);
  const previous = range(1 - 2 * period, period);
  const sum = (rows: typeof current, key: "revenue" | "profit" | "sales") =>
    rows.reduce((a, d) => a + d[key], 0);
  const revenue = sum(current, "revenue"),
    before = sum(previous, "revenue");
  const week = range(-6, 7);
  return {
    revenue,
    profit: sum(current, "profit"),
    incomplete: current.some(d=>d.incomplete),
    count: sum(current, "sales"),
    difference: revenue - before,
    changePercent: before > 0 ? ((revenue - before) / before) * 100 : null,
    week,
    weekTotal: sum(week, "revenue"),
  };
}
