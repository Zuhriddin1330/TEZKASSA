import React, { useRef, useState } from "react";
import {
  Alert,
  Share,
  Pressable,
  Text,
  TextInput,
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { openDatabaseSync } from "expo-sqlite";
import {
  initialize,
  products,
  add,
  sell,
  type Basket,
  type Receipt,
} from "./ledger";

const db = openDatabaseSync("tezkassa.db");
initialize(db);
const money = (n: number) =>
  String(n).replace(/\B(?=(\d{3})+(?!\d))/g, " ") + " so‘m";
const blank = { code: "", name: "", cost: "", price: "", stock: "" };
const labels = {
  code: "Raqamli shtrix-kod",
  name: "Mahsulot nomi",
  cost: "Kelish narxi",
  price: "Sotish narxi",
  stock: "Soni (dona)",
};
const green = "#047857",
  ink = "#102f32";
function Button({
  title,
  tap,
  light = false,
}: {
  title: string;
  tap: () => void;
  light?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={tap}
      style={({ pressed }) => ({
        borderRadius: 14,
        padding: 14,
        backgroundColor: light ? "#def4eb" : green,
        opacity: pressed ? 0.65 : 1,
      })}
    >
      <Text
        style={{
          color: light ? green : "white",
          fontWeight: "700",
          textAlign: "center",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
function history() {
  return db
    .getAllSync<{ receipt: string }>(
      "SELECT receipt FROM sales ORDER BY time DESC",
    )
    .map((x) => JSON.parse(x.receipt) as Receipt);
}
export default function App() {
  const [items, refresh] = useState(() => products(db)),
    [sales, reload] = useState(history);
  const [page, go] = useState("Kassa"),
    [cart, setCart] = useState<Basket>({}),
    [cash, pay] = useState(""),
    [query, search] = useState("");
  const [form, fill] = useState(blank),
    [receipt, show] = useState<Receipt>(),
    [camera, scan] = useState(false);
  const [permission, request] = useCameraPermissions();
  const locked = useRef(false),
    ticket = useRef(String(Date.now()));
  const lines = items.filter((p) => cart[p.code] > 0);
  const total = lines.reduce((n, p) => n + p.price * cart[p.code], 0);
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      Alert.alert("Tekshiring", String(e instanceof Error ? e.message : e));
    }
  }
  function change(code: string, delta: number) {
    const qty = (cart[code] || 0) + delta;
    if (qty > (items.find((p) => p.code === code)?.stock ?? 0))
      return Alert.alert("Qoldiq yetarli emas");
    const next = { ...cart };
    if (qty > 0) next[code] = qty;
    else delete next[code];
    setCart(next);
    pay("");
  }
  function lookup(code: string) {
    if (locked.current) return;
    locked.current = true;
    scan(false);
    if (!/^\d{1,32}$/.test(code)) return Alert.alert("Raqamli kod kerak");
    search("");
    if (items.some((p) => p.code === code)) change(code, 1);
    else {
      fill({ ...blank, code });
      go("Yangi mahsulot");
    }
  }
  const today = sales.filter(
    (r) => new Date(r.time).toDateString() === new Date().toDateString(),
  );
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: "#f3f7f6" }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 18, gap: 14 }}
          >
            <View style={s.row}>
              <Text
                style={{
                  fontSize: 20,
                  fontWeight: "900",
                  color: green,
                  letterSpacing: 1,
                }}
              >
                TEZKASSA
              </Text>
              <Text style={s.note}>Mahalliy sinov • 0.2</Text>
            </View>
            <Text style={s.title}>{page}</Text>
            {page === "Kassa" && (
              <>
                <View style={[s.card, { backgroundColor: ink }]}>
                  <Text style={{ color: "#a2ead0" }}>
                    SAVAT / {lines.length} xil mahsulot
                  </Text>
                  <Text style={[s.title, { color: "white" }]}>
                    {money(total)}
                  </Text>
                  {lines.map((p) => (
                    <View style={s.row} key={p.code}>
                      <Text style={{ flex: 1, color: "white" }}>
                        {p.name} × {cart[p.code]} · {money(p.price * cart[p.code])}
                      </Text>
                      <Button light title="−" tap={() => change(p.code, -1)} />
                      <Button title="+" tap={() => change(p.code, 1)} />
                      <Button light title="×" tap={() => change(p.code, -cart[p.code])} />
                    </View>
                  ))}
                  {!!total && (
                    <Button
                      title="To‘lovga o‘tish"
                      tap={() => go("Naqd to‘lov")}
                    />
                  )}
                </View>
                {camera ? (
                  <>
                    <CameraView
                      style={{ height: 220 }}
                      barcodeScannerSettings={{
                        barcodeTypes: ["ean13", "ean8", "upc_a", "code128"],
                      }}
                      onBarcodeScanned={({ data }) => lookup(data)}
                    />
                    <Button light title="Yopish" tap={() => scan(false)} />
                  </>
                ) : (
                  <Button
                    title="Shtrix-kodni skanerlash"
                    tap={async () => {
                      if (permission?.granted || (await request()).granted) {
                        locked.current = false;
                        scan(true);
                      } else
                        Alert.alert(
                          "Kamera ruxsati kerak. Kodni qo‘lda kiritsangiz ham bo‘ladi.",
                        );
                    }}
                  />
                )}
              </>
            )}
            {(page === "Kassa" || page === "Ombor") && (
              <>
                <TextInput
                  style={s.input}
                  placeholder="Nom yoki shtrix-kod"
                  value={query}
                  onChangeText={search}
                />
                <Button
                  light
                  title="+ Yangi mahsulot"
                  tap={() => {
                    scan(false);
                    fill({ ...blank, code: /^\d+$/.test(query) ? query : "" });
                    go("Yangi mahsulot");
                  }}
                />
                {!items.length && (
                  <Text style={s.note}>
                    Birinchi savdo uchun mahsulot va narxini kiriting.
                  </Text>
                )}
                {items
                  .filter(
                    (p) =>
                      p.name.toLowerCase().includes(query.toLowerCase()) ||
                      p.code.includes(query),
                  )
                  .map((p) => (
                    <View style={[s.card, s.row]} key={p.code}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.bold}>{p.name}</Text>
                        <Text style={s.note}>
                          {p.code} · {p.stock} dona
                        </Text>
                        <Text style={s.bold}>{money(p.price)}</Text>
                      </View>
                      {page === "Kassa" && (
                        <Button title="+ 1" tap={() => change(p.code, 1)} />
                      )}
                    </View>
                  ))}
              </>
            )}
            {page === "Yangi mahsulot" && (
              <>
                {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
                  <View key={k}>
                    <Text style={s.note}>{labels[k]}</Text>
                    <TextInput
                      style={s.input}
                      keyboardType={k === "name" ? "default" : "number-pad"}
                      value={form[k]}
                      onChangeText={(v) => fill({ ...form, [k]: v })}
                    />
                  </View>
                ))}
                <Button
                  title="Saqlash"
                  tap={() =>
                    attempt(() => {
                      if (
                        ![form.stock, form.cost, form.price].every((v) =>
                          /^\d+$/.test(v),
                        )
                      )
                        throw Error("Son va narxlarni to‘liq kiriting");
                      add(db, {
                        ...form,
                        cost: +form.cost,
                        price: +form.price,
                        stock: +form.stock,
                      });
                      refresh(products(db));
                      search(form.code);
                      go("Kassa");
                    })
                  }
                />
              </>
            )}
            {page === "Naqd to‘lov" && (
              <>
                <Text style={s.bold}>Jami {money(total)}</Text>
                <TextInput
                  style={s.input}
                  placeholder="Olingan naqd pul"
                  keyboardType="number-pad"
                  value={cash}
                  onChangeText={pay}
                />
                <Button
                  light
                  title="Aniq summa"
                  tap={() => pay(String(total))}
                />
                <Text style={s.bold}>
                  Qaytim {money(Math.max(0, +cash - total) || 0)}
                </Text>
                <Button
                  title="To‘lovni yakunlash va chek"
                  tap={() =>
                    attempt(() => {
                      if (!/^\d+$/.test(cash) || +cash < total)
                        throw Error("Yetarli naqd pulni kiriting");
                      const id = ticket.current || String(Date.now());
                      if (!id) return;
                      const r = sell(db, id, cart, +cash);
                      ticket.current = "";
                      show(r);
                      setCart({});
                      pay("");
                      search("");
                      go("Chek");
                      refresh(products(db));
                      reload(history());
                    })
                  }
                />
              </>
            )}
            {page === "Hisobot" && (
              <>
                <View style={s.card}>
                  <Text style={s.note}>Bugungi tushum</Text>
                  <Text style={s.title}>
                    {money(today.reduce((a, b) => a + b.total, 0))}
                  </Text>
                  <Text style={s.bold}>
                    Yalpi foyda ·{" "}
                    {money(today.reduce((a, b) => a + b.profit, 0))}
                  </Text>
                </View>
                <Text style={s.bold}>Barcha savdolar ({sales.length})</Text>
                {sales.map((r) => (
                  <Button
                    key={r.id}
                    light
                    title={
                      new Date(r.time).toLocaleString() +
                      "  ·  " +
                      money(r.total)
                    }
                    tap={() => {
                      show(r);
                      go("Chek");
                    }}
                  />
                ))}
              </>
            )}
            {page === "Chek" && receipt && (
              <View style={s.card}>
                <Text style={s.bold}>FISKAL CHEK EMAS</Text>
                <Text style={s.note}>
                  № {receipt.id} · {new Date(receipt.time).toLocaleString()}
                </Text>
                {receipt.lines.map((p) => (
                  <Text key={p.code}>
                    {p.name} · {p.stock} × {money(p.price)} = {money(p.stock * p.price)}
                  </Text>
                ))}
                <Text style={s.bold}>Jami {money(receipt.total)}</Text>
                <Text>Naqd {money(receipt.cash)}</Text>
                <Text style={s.bold}>
                  Qaytim {money(receipt.cash - receipt.total)}
                </Text>
                <Button title="Chekni ulashish / chop etishga yuborish" tap={async () => { try { await Share.share({message: ["TEZKASSA", "FISKAL CHEK EMAS", "Chek № " + receipt.id, new Date(receipt.time).toLocaleString(), ...receipt.lines.map(p => p.name + " × " + p.stock + " = " + money(p.price * p.stock)), "Jami: " + money(receipt.total), "Naqd: " + money(receipt.cash), "Qaytim: " + money(receipt.cash - receipt.total)].join("\n")}); } catch { Alert.alert("Chekni ulashib bo‘lmadi"); } }} />
                <Button light title="Yangi savdo" tap={() => { ticket.current = String(Date.now()); go("Kassa"); }} />
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
        <View style={[s.row, { padding: 12, backgroundColor: "white" }]}>
          {["Kassa", "Ombor", "Hisobot"].map((tab) => (
            <View style={{ flex: 1 }} key={tab}>
              <Button
                light={page !== tab}
                title={tab}
                tap={() => {
                  if (!ticket.current) ticket.current = String(Date.now());
                  scan(false);
                  go(tab);
                }}
              />
            </View>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  card: { padding: 18, borderRadius: 20, backgroundColor: "white", gap: 12 },
  title: { fontSize: 28, fontWeight: "800", color: ink },
  bold: { fontSize: 16, fontWeight: "700", color: ink },
  note: { fontSize: 13, color: "#50676a", lineHeight: 24 },
  input: {
    backgroundColor: "white",
    padding: 15,
    borderRadius: 14,
    fontSize: 16,
    color: ink,
    borderWidth: 1,
    borderColor: "#dce6e4",
  },
});
