import {Text, TextInput} from "./localized-ui";
import React, { useRef, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { type SQLiteDatabase } from "expo-sqlite";
import {
  brandName,
  getReceiptBrand,
  getReceiptLogo,
  receiptTitle,
  saveReceiptBrand,
  validateLogo,
} from "./receipt-brand";
import { type Receipt } from "./ledger";
import { chooseProductPhoto } from "./photo-ui";
import { UIIcon, ReceiptPreview, sampleReceipt } from "./overview-ui";

export function ReceiptBrandHeader({ receipt }: { receipt: Receipt }) {
  const [broken, setBroken] = useState("");
  return (
    <View style={styles.header}>
      {!!receipt.brandLogo && broken !== receipt.brandLogo && (
        <Image
          accessibilityLabel="Do‘kon logotipi"
          resizeMode="contain"
          source={{ uri: receipt.brandLogo }}
          style={styles.logo}
          onError={() => setBroken(receipt.brandLogo || "")}
        />
      )}
      <Text style={styles.name}>{receiptTitle(receipt)}</Text>
    </View>
  );
}
export function ReceiptBrandEditor({
  db,
  fallback,
  disabled,
  onSaved,
}: {
  db: SQLiteDatabase;
  fallback: string;
  disabled?: boolean;
  onSaved: () => void;
}) {
  const initial = getReceiptBrand(db, fallback);
  const [name, setName] = useState(initial.name);
  const [logo, setLogo] = useState(() => getReceiptLogo(db, initial.logoId));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function pick() {
    if (lock.current || disabled) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = await chooseProductPhoto("gallery", 240);
      if (next) setLogo(validateLogo(next));
    } catch (e) {
      Alert.alert(
        "Logotip tanlanmadi",
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const save = () => {
    try {
      saveReceiptBrand(db, name, logo);
      onSaved();
      Alert.alert(
        "Saqlandi",
        "Do‘kon nomi va logotipi keyingi savdo chekida chiqadi.",
      );
    } catch (e) {
      Alert.alert("Saqlanmadi", e instanceof Error ? e.message : String(e));
    }
  };
  const preview = {
    ...sampleReceipt,
    brand: { name: brandName(name) || fallback },
    brandLogo: logo,
  };
  return (
    <View style={styles.panel}>
      <View style={styles.row}>
        <UIIcon name="receipt" size={27} />
        <Text style={styles.heading}>Chek dizayni</Text>
      </View>
      <Text style={styles.caption}>Do‘kon nomi</Text>
      <TextInput
        accessibilityLabel="Chekdagi do‘kon nomi"
        style={styles.input}
        maxLength={80}
        value={name}
        onChangeText={setName}
        placeholder="Masalan, Baraka Market"
        editable={!disabled && !busy}
      />
      <Text style={styles.caption}>Do‘kon logotipi (ixtiyoriy)</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Galereyadan logotip tanlash"
          disabled={disabled || busy}
          onPress={() => void pick()}
          style={styles.logoTile}
        >
          {logo ? (
            <Image
              source={{ uri: logo }}
              resizeMode="contain"
              style={{ width: 76, height: 76 }}
            />
          ) : (
            <UIIcon name="store" size={38} />
          )}
        </Pressable>
        <View style={{ flex: 1, gap: 8 }}>
          <Pressable
            disabled={disabled || busy}
            accessibilityRole="button"
            style={styles.secondary}
            onPress={() => void pick()}
          >
            <Text style={styles.secondaryText}>
              {busy
                ? "Tayyorlanmoqda…"
                : logo
                  ? "Logotipni almashtirish"
                  : "Logotip tanlash"}
            </Text>
          </Pressable>
          {!!logo && (
            <Pressable
              accessibilityRole="button"
              disabled={disabled || busy}
              onPress={() => setLogo(undefined)}
              style={styles.secondary}
            >
              <Text style={[styles.secondaryText, { color: "#A34332" }]}>
                Logotipni olib tashlash
              </Text>
            </Pressable>
          )}
        </View>
      </View>
      <Text style={styles.caption}>Oldindan ko‘rish · 58 mm</Text>
      <ReceiptPreview width={384} sample={preview} />
      <Pressable
        accessibilityRole="button"
        disabled={disabled || busy || !brandName(name)}
        onPress={save}
        style={[
          styles.save,
          (disabled || busy || !brandName(name)) && { opacity: 0.5 },
        ]}
      >
        <Text style={styles.saveText}>Saqlash</Text>
      </Pressable>
      <Text style={styles.caption}>
        Har bir do‘kon alohida. Printer logotipni oq-qora chiqarishi mumkin.
        Avvalgi cheklar saqlanadi.
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  panel: {
    backgroundColor: "white",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#DCE6DF",
    padding: 14,
    gap: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  heading: { fontSize: 19, fontWeight: "800", color: "#142923", flex: 1 },
  caption: { fontSize: 13, color: "#62706f" },
  input: {
    backgroundColor: "#F3F7F4",
    borderWidth: 1,
    borderColor: "#DCE6DF",
    padding: 12,
    borderRadius: 10,
    color: "#142923",
    fontSize: 16,
  },
  logoTile: {
    width: 88,
    height: 88,
    borderWidth: 1,
    borderColor: "#DCE6DF",
    borderRadius: 12,
    backgroundColor: "#F4F8F5",
    alignItems: "center",
    justifyContent: "center",
  },
  secondary: {
    padding: 12,
    borderRadius: 10,
    backgroundColor: "#E3F3ED",
    alignItems: "center",
  },
  secondaryText: {
    fontWeight: "700",
    color: "#28634e",
    fontSize: 13,
    textAlign: "center",
  },
  save: {
    backgroundColor: "#087F5B",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
  },
  saveText: { color: "white", fontSize: 15, fontWeight: "800" },
  header: { alignItems: "center", paddingVertical: 10, gap: 8 },
  logo: { width: 150, height: 84 },
  name: {
    fontSize: 22,
    fontWeight: "900",
    color: "#142923",
    textAlign: "center",
  },
});
