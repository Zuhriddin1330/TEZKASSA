import {Text, TextInput} from "./localized-ui";
import React, { useState } from "react";
import { View, Pressable, StyleSheet } from "react-native";
import type { Product } from "./ledger";
import {
  decimal,
  gross,
  qty,
  safeQty,
  scale,
  type Unit,
  type Pack,
} from "./units";
import { money } from "./receipt-format";
export const newOptions = {
  internal: false,
  unit: "dona" as Unit,
  kind: "dona" as Pack | "dona",
  size: "",
  price: "",
  code: "",
};
export type Options = typeof newOptions;
export function Choices({
  values,
  active,
  onPick,
}: {
  values: string[];
  active: string;
  onPick: (value: string) => void;
}) {
  return (
    <View style={s.row}>
      {values.map((v) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === active }}
          onPress={() => onPick(v)}
          style={[s.choice, v === active && s.active]}
        >
          <Text style={[s.label, v === active && { color: "white" }]}>{v}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function PackFields({
  opt,
  set,
  scan,
  stock,
  cost,
  editing,
}: {
  editing?: boolean;
  opt: Options;
  set: (opt: Options) => void;
  scan?: () => void;
  stock: string;
  cost: string;
}) {
  const n = Number(opt.size),
    q = Number(stock),
    c = Number(cost);
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.title}>{editing ? "O‘ram sozlamasi" : "Kirim turi"}</Text>
      <Choices
        values={["dona", "blok", "quti"]}
        active={opt.kind}
        onPick={(v) => set({ ...opt, kind: v as Options["kind"] })}
      />
      {opt.kind !== "dona" && (
        <>
          <Text>Bir o‘ramdagi dona</Text>
          <TextInput
            style={s.input}
            value={opt.size}
            placeholder="Masalan, 6"
            keyboardType="number-pad"
            onChangeText={(size) => set({ ...opt, size })}
          />
          <Text>Butun o‘ramning sotish narxi</Text>
          <TextInput
            style={s.input}
            value={opt.price}
            keyboardType="number-pad"
            placeholder="Masalan, 68000"
            onChangeText={(price) => set({ ...opt, price })}
          />
          <Text>O‘ram shtrix-kodi (ixtiyoriy)</Text>
          <TextInput
            style={s.input}
            value={opt.code}
            keyboardType="number-pad"
            maxLength={32}
            onChangeText={(code) => set({ ...opt, code })}
          />
          {scan && (
            <Pressable style={s.choice} onPress={scan}>
              <Text style={s.label}>O‘ram kodini skanerlash</Text>
            </Pressable>
          )}
          {!editing &&
            Number.isSafeInteger(n) &&
            n >= 2 &&
            Number.isSafeInteger(q * n) &&
            Number.isSafeInteger(c) && (
              <View style={s.summary}>
                <Text style={s.title}>Jami kirim · {q * n} dona</Text>
                <Text>
                  Dona tannarxi · {money(Math.round(c / n))}
                  {c % n ? " (yaxlitlangan)" : ""}
                </Text>
              </View>
            )}
        </>
      )}
    </View>
  );
}
export function SalePicker({
  p,
  available,
  subtract,
  onApply,
}: {
  p: Product;
  available: number;
  subtract: boolean;
  onApply: (n: number, k: number) => void;
}) {
  const [v, set] = useState(""),
    [pack, choose] = useState(false);
  const n = pack ? Number(v) * (p.packSize || 0) : safeQty(p, v);
  const valid =
    Number.isSafeInteger(n) &&
    n > 0 &&
    n <= available &&
    (!pack || /^\d+$/.test(v));
  let sum = 0;
  if (valid)
    try {
      sum = gross(p, n, pack ? Number(v) : 0);
    } catch {}
  const unit = p.unit || "dona";
  return (
    <>
      <Text style={s.title}>{p.name}</Text>
      <Text>
        {money(p.price)} / {unit} · {subtract ? "Savatda" : "Mavjud"}{" "}
        {qty(p, available)}
      </Text>
      {!!p.packSize && (
        <Choices
          values={["dona", p.packKind + " · " + p.packSize + " dona"]}
          active={pack ? p.packKind + " · " + p.packSize + " dona" : "dona"}
          onPick={(v) => {
            choose(v !== "dona");
            set("1");
          }}
        />
      )}
      <Text>
        {unit === "kg" ? "Vaznni kiriting" : "Miqdorni kiriting"} (
        {pack ? p.packKind : unit})
      </Text>
      <TextInput
        autoFocus
        placeholder="0"
        value={v}
        maxLength={12}
        keyboardType={scale(p) > 1 ? "decimal-pad" : "number-pad"}
        onChangeText={set}
        style={[
          s.input,
          { fontSize: 26, textAlign: "center", fontWeight: "700" },
        ]}
      />
      <View style={s.row}>
        {(scale(p) > 1 ? [250, 500, 1000] : [1, 2, 3]).map((q) => (
          <Pressable
            key={q}
            style={s.choice}
            onPress={() => set(decimal(p, q))}
          >
            <Text style={s.label}>
              {unit === "kg" && q < 1000
                ? q + " g"
                : pack
                  ? q + " " + p.packKind
                  : qty(p, q)}
            </Text>
          </Pressable>
        ))}
      </View>
      {!!v && !valid && (
        <Text style={{ color: "#a34332" }}>
          Miqdor noto‘g‘ri yoki qoldiq yetarli emas.
        </Text>
      )}
      {valid && (
        <View style={s.summary}>
          <Text style={s.title}>
            {qty(p, n)} · {money(sum)}
          </Text>
        </View>
      )}
      <Pressable
        style={[s.choice, s.active, { opacity: valid && sum ? 1 : 0.4 }]}
        disabled={!valid || !sum}
        onPress={() => onApply(n, pack ? Number(v) : 0)}
      >
        <Text style={[s.label, { color: "white" }]}>
          {subtract ? "Savatdan ayirish" : "Savatga qo‘shish"}
        </Text>
      </Pressable>
    </>
  );
}
const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 6 },
  choice: {
    flexGrow: 1,
    backgroundColor: "#e8f3ef",
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  active: { backgroundColor: "#087F5B" },
  label: { fontSize: 15, fontWeight: "700", color: "#07573f" },
  title: { fontSize: 18, fontWeight: "800", color: "#153b34" },
  input: {
    borderWidth: 1,
    borderColor: "#cfded8",
    padding: 12,
    color: "#142f28",
    borderRadius: 12,
    backgroundColor: "#fff",
  },
  summary: {
    backgroundColor: "#dbf5e8",
    padding: 14,
    borderRadius: 14,
    gap: 5,
  },
});
