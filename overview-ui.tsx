import {Text, TextInput} from "./localized-ui";
import { receiptTitle } from "./receipt-brand";
import { qty } from "./units";
import React from "react";
import { View, Pressable, StyleSheet, Image } from "react-native";
import Svg, { Path, Rect, Circle } from "react-native-svg";
import { money, receiptQR } from "./receipt";
import type { Receipt, ExpiryBatch } from "./ledger";
import { expiryLabel, expiryStatus } from "./expiry";
import { type DashboardPeriod, dashboardData } from "./dashboard";
import { dailyReports, inventorySummary } from "./daily-report";
export const forest = "#064C3A",
  green = "#087F5B",
  ink = "#142923",
  muted = "#67746E";
export type IconName =
  | "store"
  | "chart"
  | "cart"
  | "box"
  | "calendar"
  | "alert"
  | "printer"
  | "scan"
  | "settings"
  | "receipt"
  | "chevron"
  | "back"
  | "check"
  | "bluetooth"
  | "clock";
const paths: Record<IconName, string> = {
  store:
    "M3 10l2-6h14l2 6M3 10a3 3 0 006 0 3 3 0 006 0 3 3 0 006 0M5 13v7h14v-7M10 20v-6h4v6",
  chart: "M4 20V11h4v9M10 20V4h4v16M16 20v-8h4v8M3 21h18",
  cart: "M2 3h3l3 12h11l3-9H6M9 19h.01M19 19h.01",
  box: "M12 3l9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5",
  calendar: "M4 6h16v15H4zM8 3v6M16 3v6M4 11h16",
  alert: "M12 3L2 21h20L12 3zM12 9v5M12 17h.01",
  printer: "M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 12h1",
  scan: "M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5M7 7v10M10 7v10M14 7v10M17 7v10",
  settings:
    "M10.3 2.8h3.4l.8 3 1.7.9 3-.8 1.7 2.9-2.2 2.2v2l2.2 2.2-1.7 2.9-3-.8-1.7.9-.8 3h-3.4l-.8-3-1.7-.9-3 .8-1.7-2.9 2.2-2.2v-2L3.1 8.8l1.7-2.9 3 .8 1.7-.9z",
  receipt: "M5 3h14v18l-3-2-4 2-4-2-3 2V3zM8 8h8M8 12h8M8 16h5",
  chevron: "M9 5l7 7-7 7",
  back: "M15 5l-7 7 7 7M8 12h13",
  check: "M4 12l5 5L20 6",
  bluetooth: "M12 2v20l7-6L5 6M5 18L19 8l-7-6",
  clock: "M12 4a8 8 0 100 16 8 8 0 000-16zM12 7v5l3 2",
};
export function UIIcon({
  name,
  size = 24,
  color = forest,
}: {
  name: IconName;
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={paths[name]}
        stroke={color}
        fill="none"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {name === "settings" && (
        <Circle
          cx={12}
          cy={12}
          r={3.2}
          stroke={color}
          strokeWidth={1.9}
          fill="none"
        />
      )}
      {name === "cart" && (
        <>
          <Circle cx={9} cy={20} r={1.3} fill={color} />
          <Circle cx={19} cy={20} r={1.3} fill={color} />
        </>
      )}
    </Svg>
  );
}
export function SectionTitle({
  name,
  title,
  onBack,
}: {
  name: IconName;
  title: string;
  onBack?: () => void;
}) {
  return (
    <View style={u.row}>
      {onBack && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Orqaga"
          onPress={onBack}
          style={u.back}
        >
          <UIIcon name="back" />
        </Pressable>
      )}
      <UIIcon name={name} size={30} />
      <Text style={u.heading}>{title}</Text>
    </View>
  );
}
export function Tile({
  icon,
  label,
  value,
  tone = "normal",
  onPress,
}: {
  icon: IconName;
  label: string;
  value: string | number;
  tone?: "normal" | "warning" | "danger";
  onPress?: () => void;
}) {
  const c =
    tone === "danger" ? "#B42318" : tone === "warning" ? "#A65B09" : forest;
  const content = (
    <>
      <UIIcon name={icon} color={c} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[u.small, { color: c }]}>{label}</Text>
        <Text style={[u.value, { color: c }]}>{value}</Text>
      </View>
    </>
  );
  const style = [
    u.tile,
    {
      backgroundColor:
        tone === "danger"
          ? "#FDE9E7"
          : tone === "warning"
            ? "#FFF2DA"
            : "white",
      borderColor:
        tone === "danger"
          ? "#F4CEC9"
          : tone === "warning"
            ? "#F5DCB4"
            : "#DCE4DF",
    },
  ];
  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={style}>
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}
export function Overview({
  dates,
  today,
  period,
  setPeriod,
  inv,
  expired,
  soon,
  onExpiry,
  onStock,
  onReports,
}: {
  dates: ReturnType<typeof dailyReports>;
  today: string;
  period: DashboardPeriod;
  setPeriod: (p: DashboardPeriod) => void;
  inv: ReturnType<typeof inventorySummary>;
  expired: number;
  soon: number;
  onExpiry: () => void;
  onStock: (mode: "low" | "empty") => void;
  onReports: () => void;
}) {
  const d = dashboardData(dates, today, period);
  const week = d.week;
  const min = Math.min(0, ...week.map((v) => v.revenue)),
    max = Math.max(0, ...week.map((v) => v.revenue)),
    span = max - min || 1;
  const posH = (max / span) * 105,
    negH = (-min / span) * 105;
  const label = (n: number) =>
    Math.abs(n) >= 1000000
      ? (n / 1000000).toLocaleString("en-US", { maximumFractionDigits: 1 }) +
        " mln"
      : Math.abs(n) >= 1000
        ? (n / 1000).toLocaleString("en-US", { maximumFractionDigits: 1 }) +
          " ming"
        : String(n);
  return (
    <>
      <View style={[u.panel, { gap: 8, padding: 10 }]}>
        <View style={u.row}>
          <UIIcon name="calendar" size={20} />
          <Text style={u.small}>
            {period === 1
              ? today
              : period === 7
                ? "So‘nggi 7 kun"
                : "So‘nggi 30 kun"}
          </Text>
        </View>
        <View style={u.row}>
          {([1, 7, 30] as const).map((p) => (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: period === p }}
              onPress={() => setPeriod(p)}
              style={[u.segment, period === p && u.active]}
            >
              <Text style={[u.segmentText, period === p && { color: "white" }]}>
                {p === 1 ? "Bugun" : p + " kun"}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View style={u.hero}>
        <View style={u.row}>
          <UIIcon name="chart" color="white" />
          <Text style={u.whiteLabel}>Tushum</Text>
        </View>
        <Text style={u.heroAmount} adjustsFontSizeToFit numberOfLines={1}>
          {money(d.revenue)}
        </Text>
        <Text
          style={{
            color: d.difference < 0 ? "#FFD3CE" : "#B9F6CA",
            fontWeight: "700",
            fontSize: 13,
          }}
        >
          {d.difference > 0 ? "↑ +" : d.difference < 0 ? "↓ " : ""}
          {money(d.difference)}{" "}
          {d.changePercent === null
            ? ""
            : "(" +
              (d.changePercent > 0 ? "+" : "") +
              d.changePercent.toFixed(1) +
              "%)"}{" "}
          · avvalgi davrga nisbatan
        </Text>
        <Text style={{ color: "#D8EBE3", fontSize: 12 }}>
          Qaytarishlar chegirilgan
        </Text>
      </View>
      <View style={u.row}>
        <Tile
          icon="chart"
          label="Hisoblangan foyda"
          value={d.incomplete ? "Tannarx noma’lum" : money(d.profit)}
          tone={d.profit < 0 ? "danger" : "normal"}
        />
        <Tile icon="receipt" label="Savdolar" value={d.count + " ta"} />
      </View>
      <View style={u.panel}>
        <View style={u.row}>
          <Text style={[u.bold, { flex: 1 }]}>Haftalik tushum</Text>
          <Text style={u.small}>{label(d.weekTotal)} so‘m</Text>
        </View>
        <View
          style={{
            flexDirection: "row",
            gap: 4,
            alignItems: "stretch",
            paddingTop: 8,
          }}
        >
          {week.map((v, i) => (
            <View
              key={v.date}
              style={{ flex: 1, minWidth: 0, alignItems: "center", gap: 4 }}
            >
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontSize: 10, fontWeight: "600", color: ink }}
              >
                {label(v.revenue)}
              </Text>
              <View
                style={{
                  height: Math.max(2, posH + negH),
                  width: "100%",
                  justifyContent: "flex-start",
                }}
              >
                <View
                  style={{
                    height: posH,
                    justifyContent: "flex-end",
                    alignItems: "center",
                    borderBottomWidth: 1,
                    borderBottomColor: "#CAD8D0",
                  }}
                >
                  <View
                    style={{
                      height:
                        v.revenue > 0
                          ? Math.max(2, (v.revenue / span) * 105)
                          : 0,
                      width: "78%",
                      borderTopLeftRadius: 4,
                      borderTopRightRadius: 4,
                      backgroundColor: i === 6 ? forest : "#70B990",
                    }}
                  />
                </View>
                {negH > 0 && (
                  <View style={{ height: negH, alignItems: "center" }}>
                    <View
                      style={{
                        height:
                          v.revenue < 0
                            ? Math.max(2, (-v.revenue / span) * 105)
                            : 0,
                        width: "78%",
                        backgroundColor: "#C75C50",
                        borderBottomLeftRadius: 4,
                        borderBottomRightRadius: 4,
                      }}
                    />
                  </View>
                )}
              </View>
              <Text style={u.small}>
                {
                  ["Yak", "Du", "Se", "Cho", "Pay", "Ju", "Sha"][
                    new Date(v.date + "T00:00:00Z").getUTCDay()
                  ]
                }
              </Text>
              <Text style={{ fontSize: 10, color: muted }}>
                {v.date.slice(8)}
              </Text>
            </View>
          ))}
        </View>
        <Text style={u.small}>So‘nggi 7 kun · so‘m</Text>
      </View>
      <View style={u.panel}>
        <View style={u.row}>
          <UIIcon name="box" />
          <Text style={u.bold}>Ombor holati</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          style={u.alertRow}
          onPress={() => onStock("low")}
        >
          <UIIcon name="alert" color="#B57516" />
          <View style={{ flex: 1 }}>
            <Text style={u.bold}>Tugayotgan</Text>
            <Text style={u.small}>5 birlik yoki kam</Text>
          </View>
          <Text style={[u.count, { color: "#B57516" }]}>{inv.low.length}</Text>
          <UIIcon name="chevron" size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={u.alertRow}
          onPress={() => onStock("empty")}
        >
          <UIIcon name="box" color="#B42318" />
          <View style={{ flex: 1 }}>
            <Text style={u.bold}>Tugagan</Text>
            <Text style={u.small}>Zaxira yo‘q</Text>
          </View>
          <Text style={[u.count, { color: "#B42318" }]}>
            {inv.empty.length}
          </Text>
          <UIIcon name="chevron" size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          style={u.alertRow}
          onPress={onExpiry}
        >
          <UIIcon name="calendar" color="#B57516" />
          <View style={{ flex: 1 }}>
            <Text style={u.bold}>Yaroqlilik muddati</Text>
            <Text style={u.small}>
              {expired} o‘tgan · {soon} yaqin partiya
            </Text>
          </View>
          <UIIcon name="chevron" size={18} />
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={onReports}
        style={u.primary}
      >
        <Text style={u.primaryText}>Batafsil savdo hisoboti</Text>
        <UIIcon name="chevron" color="white" />
      </Pressable>
      <Text style={u.small}>
        Foyda: qaytarishlar, tannarx, kiritilgan xarajat va hisobdan
        chiqarishlar bilan. Soliq va kiritilmagan xarajatlar hisobga olinmagan.
      </Text>
    </>
  );
}
export function BatchRow({
  batch,
  today,
  onPress,
  thumbnail,
}: {
  thumbnail?: React.ReactNode;
  batch: ExpiryBatch;
  today: string;
  onPress: () => void;
}) {
  const status = expiryStatus(batch.date, today);
  const c =
    status === "expired"
      ? "#B42318"
      : status === "soon"
        ? "#A65B09"
        : status === "unknown"
          ? "#626D66"
          : forest;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        u.panel,
        { flexDirection: "row", alignItems: "center", gap: 10, padding: 11 },
      ]}
    >
      {thumbnail ?? (
        <View style={u.productIcon}>
          <UIIcon name="box" size={31} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <Text style={u.bold}>{batch.name}</Text>
        <Text style={u.small}>
          {batch.code} · Partiya: {qty(batch, batch.quantity)}
        </Text>
        <Text style={u.small}>Yaroqlilik: {batch.date || "Kiritilmagan"}</Text>
        <View
          style={{
            alignSelf: "flex-start",
            backgroundColor:
              status === "expired"
                ? "#FDE9E7"
                : status === "soon"
                  ? "#FFF2DA"
                  : "#E8F0EC",
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderRadius: 6,
          }}
        >
          <Text style={{ fontSize: 12, color: c, fontWeight: "700" }}>
            {expiryLabel(batch.date, today)}
          </Text>
        </View>
      </View>
      <UIIcon name="chevron" size={19} color={muted} />
    </Pressable>
  );
}
export const sampleReceipt: Receipt = {
  id: "SINOV-0001",
  test: true,
  time: Date.parse("2026-12-28T05:24:00Z"),
  lines: [
    { code: "01", name: "Non", stock: 2, price: 6000, cost: 0 },
    { code: "02", name: "Sut (1 l)", stock: 1, price: 15000, cost: 0 },
    { code: "03", name: "Sharbat", stock: 1, price: 18000, cost: 0 },
  ],
  subtotal: 45000,
  total: 45000,
  discount: 0,
  profit: 45000,
  cash: 50000,
};
export function ReceiptPreview({
  sample = sampleReceipt,
  width,
}: {
  sample?: Receipt;
  width: 384 | 576;
}) {
  const q = receiptQR(sample);
  return (
    <View
      style={{
        alignItems: "center",
        backgroundColor: "#EDF1EE",
        padding: 16,
        borderRadius: 13,
      }}
    >
      <View
        style={[
          u.paper,
          { width: width === 384 ? "92%" : "100%", maxWidth: 330 },
        ]}
      >
        {!!sample.brandLogo && (
          <Image
            source={{ uri: sample.brandLogo }}
            resizeMode="contain"
            style={{ width: 110, height: 66, alignSelf: "center" }}
          />
        )}
        <Text
          style={{
            fontSize: 20,
            fontWeight: "900",
            textAlign: "center",
            color: "#111",
          }}
        >
          {receiptTitle(sample)}
        </Text>
        <Text style={{ textAlign: "center", fontSize: 12, color: "#111" }}>
          SINOV CHEKI · FISKAL CHEK EMAS
        </Text>
        <View style={u.dash} />
        {sample.lines.map((p) => (
          <View style={u.row} key={p.code}>
            <Text style={{ fontSize: 12, color: "#111", flex: 1 }}>
              {p.name} · {p.stock} × {p.price.toLocaleString("en-US")}
            </Text>
            <Text style={{ fontSize: 12, color: "#111" }}>
              {(p.price * p.stock).toLocaleString("en-US")}
            </Text>
          </View>
        ))}
        <View style={u.dash} />
        <View style={u.row}>
          <Text style={u.bold}>Jami</Text>
          <Text style={u.bold}>{money(sample.total)}</Text>
        </View>
        <Svg
          width={104}
          height={104}
          viewBox={`0 0 ${q.size} ${q.size}`}
          style={{ alignSelf: "center" }}
        >
          <Rect width={q.size} height={q.size} fill="white" />
          <Path d={q.path} fill="black" />
        </Svg>
        <Text style={{ fontSize: 10, color: "#555", textAlign: "center" }}>
          Ichki sinov kodi · Savdo emas
        </Text>
      </View>
    </View>
  );
}
export const u = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  back: { padding: 4 },
  heading: { fontSize: 25, fontWeight: "800", color: ink, flex: 1 },
  panel: {
    backgroundColor: "white",
    borderWidth: 1,
    borderColor: "#DCE4DF",
    borderRadius: 13,
    padding: 13,
    gap: 10,
  },
  tile: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  small: { fontSize: 12, color: muted },
  bold: { fontSize: 15, fontWeight: "800", color: ink },
  value: { fontSize: 19, fontWeight: "800", color: forest },
  count: { fontSize: 21, fontWeight: "800" },
  hero: { backgroundColor: forest, borderRadius: 14, padding: 15, gap: 9 },
  heroAmount: { fontSize: 31, fontWeight: "900", color: "white" },
  whiteLabel: { fontSize: 15, color: "white", fontWeight: "700" },
  segment: {
    flex: 1,
    borderRadius: 7,
    paddingVertical: 10,
    backgroundColor: "#EEF3EF",
    alignItems: "center",
  },
  active: { backgroundColor: forest },
  segmentText: { fontSize: 13, fontWeight: "700", color: forest },
  alertRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 9,
    gap: 9,
    borderTopWidth: 1,
    borderTopColor: "#E4EBE6",
  },
  primary: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: forest,
    borderRadius: 10,
    minHeight: 50,
    padding: 12,
  },
  primaryText: { fontSize: 15, color: "white", fontWeight: "800" },
  productIcon: {
    width: 51,
    height: 58,
    backgroundColor: "#E5F0E9",
    borderRadius: 9,
    justifyContent: "center",
    alignItems: "center",
  },
  paper: {
    backgroundColor: "white",
    padding: 16,
    gap: 8,
    elevation: 3,
    shadowColor: "#000",
    shadowOpacity: 0.14,
    shadowRadius: 5,
  },
  dash: {
    borderBottomColor: "#9AA49D",
    borderBottomWidth: 1,
    borderStyle: "dashed",
  },
});
