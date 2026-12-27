import React, { useState, useRef } from "react";
import {
  Alert,
  Pressable,
  Text,
  TextInput,
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Modal,
  Keyboard,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { openDatabaseSync } from "expo-sqlite";
import Svg, { Path, Rect } from "react-native-svg";
import {
  initialize,
  products,
  add,
  sell,
  refund,
  refunds,
  returnQuote,
  archivedProducts,
  archiveProduct,
  restoreProduct,
  restock,
  expenses,
  addExpense,
  getSetting,
  setSetting,
  type Product,
  type Receipt,
} from "./ledger";
import {
  emptyCheckout,
  changeQuantity,
  parseMoney,
  newId,
  type Checkout,
} from "./checkout-state";
import { money, receiptQR, printReceipt, shareReceipt } from "./receipt";
import { dailyReports, inventorySummary, storeDate } from "./daily-report";
import {
  directPrinterAvailable,
  openBluetoothSettings,
  pairedPrinters,
  checkPrinter,
  testPrinter,
  printBluetooth,
  type PrinterConfig,
  type PrinterDevice,
} from "./printer";
const db = openDatabaseSync("tezkassa.db");
initialize(db);
const green = "#30765e",
  ink = "#1b3031",
  muted = "#62706f";
const blank = { code: "", name: "", cost: "", price: "", stock: "" };
const labels = {
  code: "Shtrix-kod",
  name: "Mahsulot nomi",
  cost: "Kelish narxi",
  price: "Sotish narxi",
  stock: "Soni (dona)",
};
function history() {
  return db
    .getAllSync<{ receipt: string }>(
      "SELECT receipt FROM sales ORDER BY time DESC",
    )
    .map((r) => JSON.parse(r.receipt) as Receipt);
}
function Button({
  title,
  onPress,
  tone = "green",
  disabled = false,
  small = false,
}: {
  title: string;
  onPress: () => void;
  tone?: "green" | "light" | "danger" | "neutral" | "dark";
  disabled?: boolean;
  small?: boolean;
}) {
  const colors = {
    green: [green, "white"],
    light: ["#e3f3ed", "#28634e"],
    danger: ["#fcece6", "#a34332"],
    neutral: ["#eef1f1", ink],
    dark: ["#294746", "white"],
  };
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        {
          backgroundColor: colors[tone][0],
          paddingHorizontal: small ? 8 : 12,
          paddingVertical: small ? 9 : 14,
          opacity: disabled ? 0.45 : pressed ? 0.72 : 1,
        },
      ]}
    >
      <Text
        style={{
          fontSize: small ? 13 : 15,
          fontWeight: "700",
          color: colors[tone][1],
          textAlign: "center",
        }}
      >
        {title}
      </Text>
    </Pressable>
  );
}
function Sheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <Modal
      transparent
      animationType="slide"
      visible={visible}
      onRequestClose={onClose}
    >
      <View style={s.overlay}>
        <KeyboardAvoidingView behavior="padding" style={s.sheet}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 12 }}
          >
            {children}
            <Button tone="neutral" title="Yopish" onPress={onClose} />
          </ScrollView>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}
export default function App() {
  const [items, setItems] = useState(() => products(db));
  const [sales, setSales] = useState(history);
  const [returns, setReturns] = useState(() => refunds(db));
  const [page, setPage] = useState("Kassa");
  const [archived, setArchived] = useState(() => archivedProducts(db));
  const [expenseList, setExpenseList] = useState(() => expenses(db));
  const [reportDate, setReportDate] = useState(() => storeDate(Date.now()));
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expenseName, setExpenseName] = useState("");
  const [expenseAmount, setExpenseAmount] = useState("");
  const expenseLock = useRef(false);
  const [incoming, setIncoming] = useState<Product>();
  const [incomingQty, setIncomingQty] = useState("");
  const incomingLock = useRef(false);
  const [showArchive, setShowArchive] = useState(false);
  const [devices, setDevices] = useState<PrinterDevice[]>([]);
  const [printer, setPrinter] = useState<PrinterConfig | undefined>(() => {
    try {
      const value = JSON.parse(getSetting(db, "printer") ?? "null");
      if (
        value &&
        typeof value.name === "string" &&
        typeof value.address === "string" &&
        (value.width === 384 || value.width === 576)
      )
        return value;
    } catch {}
    return undefined;
  });
  const [printerWidth, setPrinterWidth] = useState<384 | 576>(
    printer?.width ?? 384,
  );
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printerStatus, setPrinterStatus] = useState("");
  const printerLock = useRef(false);
  const runPrinter = async (action: () => Promise<void>) => {
    if (printerLock.current) return;
    printerLock.current = true;
    setPrinterBusy(true);
    setPrinterStatus("");
    try {
      await action();
    } catch (e) {
      setPrinterStatus(e instanceof Error ? e.message : String(e));
    } finally {
      printerLock.current = false;
      setPrinterBusy(false);
    }
  };
  function savePrinter(value: PrinterConfig | undefined) {
    attempt(() => {
      setSetting(db, "printer", JSON.stringify(value ?? null));
      setPrinter(value);
      setPrinterStatus(
        value
          ? "Printer tanlandi. Ulanishni tekshiring."
          : "Printer tanlovi olib tashlandi.",
      );
    });
  }
  const [state, setState] = useState(emptyCheckout);
  const current = useRef(state);
  function update(next: Checkout) {
    current.current = next;
    setState(next);
  }
  function patch(next: Partial<Checkout>) {
    update({ ...current.current, ...next });
  }
  const [form, setForm] = useState(blank);
  const [adding, setAdding] = useState(false);
  const [formCamera, setFormCamera] = useState(false);
  const formScanLock = useRef(true);
  const formScanRequest = useRef(0);
  const [scanAdd, setScanAdd] = useState(false);
  const [camera, setCamera] = useState(false);
  const [armed, setArmed] = useState(false);
  const scanLock = useRef(true);
  const [permission, request] = useCameraPermissions();
  const [payment, setPayment] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const printLock = useRef(false);
  const saleLock = useRef(false);
  const [returnLine, setReturnLine] = useState<{
    receipt: Receipt;
    product: Product;
  }>();
  const [returnQty, setReturnQty] = useState("1");
  const returnLock = useRef(false);
  const lines = items.filter((p) => state.basket[p.code] > 0);
  const subtotal = lines.reduce(
    (a, p) => a + p.price * state.basket[p.code],
    0,
  );
  const discount = Number(state.discount) || 0,
    total = subtotal - discount;
  const filtered = items.filter(
    (p) =>
      p.name.toLowerCase().includes(state.query.toLowerCase()) ||
      p.code.includes(state.query),
  );
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      Alert.alert("Tekshiring", e instanceof Error ? e.message : String(e));
    }
  }
  function refresh() {
    setItems(products(db));
    setSales(history());
    setReturns(refunds(db));
    setArchived(archivedProducts(db));
    setExpenseList(expenses(db));
  }
  function change(p: Product, n: number) {
    attempt(() => update(changeQuantity(current.current, p, n)));
  }
  function closeScanner() {
    scanLock.current = true;
    setArmed(false);
    setCamera(false);
  }
  function arm() {
    scanLock.current = false;
    setArmed(true);
  }
  function navigate(tab: string) {
    closeScanner();
    Keyboard.dismiss();
    setPage(tab);
  }
  function closeFormScanner() {
    formScanRequest.current++;
    formScanLock.current = true;
    setFormCamera(false);
  }
  function closeProductForm() {
    closeFormScanner();
    setAdding(false);
    Keyboard.dismiss();
  }
  async function openFormScanner() {
    closeScanner();
    Keyboard.dismiss();
    const generation = ++formScanRequest.current;
    try {
      const granted = permission?.granted || (await request()).granted;
      if (generation !== formScanRequest.current) return;
      if (!granted) {
        Alert.alert(
          "Kamera ruxsati kerak",
          "Shtrix-kodni qo‘lda ham kiritishingiz mumkin.",
        );
        return;
      }
      formScanLock.current = false;
      setFormCamera(true);
    } catch {
      if (generation === formScanRequest.current)
        Alert.alert("Kamera ochilmadi", "Shtrix-kodni qo‘lda kiriting.");
    }
  }
  function scannedFormCode(data: string) {
    if (formScanLock.current) return;
    closeFormScanner();
    if (!/^\d{1,32}$/.test(data)) {
      Alert.alert(
        "Shtrix-kod yaroqsiz",
        "Raqamli shtrix-kodni skanerlang yoki qo‘lda kiriting.",
      );
      return;
    }
    setForm((prev) => ({ ...prev, code: data }));
    const existing = [...products(db), ...archivedProducts(db)].find(
      (p) => p.code === data,
    );
    if (existing) {
      Alert.alert(
        "Mahsulot omborda mavjud",
        existing.name +
          " · " +
          existing.stock +
          " dona. Takroriy mahsulot saqlanmaydi.",
      );
    }
  }
  function addForm(code = "", fromScan = false) {
    closeScanner();
    closeFormScanner();
    setForm({ ...blank, code });
    setScanAdd(fromScan);
    setAdding(true);
  }
  async function startScan() {
    try {
      if (permission?.granted || (await request()).granted) {
        Keyboard.dismiss();
        setCamera(true);
        arm();
      } else
        Alert.alert(
          "Kamera ruxsati kerak",
          "Mahsulotni qidiruv orqali ham qo‘shish mumkin.",
        );
    } catch {
      Alert.alert("Kamera ochilmadi");
    }
  }
  function scanned(code: string) {
    if (scanLock.current) return;
    scanLock.current = true;
    setArmed(false);
    if (!/^\d{1,32}$/.test(code)) {
      Alert.alert("Raqamli shtrix-kod kerak");
      return;
    }
    const p = items.find((i) => i.code === code);
    if (p) {
      change(p, 1);
      patch({ query: "" });
    } else addForm(code, true);
  }
  function complete() {
    if (saleLock.current) return;
    saleLock.current = true;
    try {
      const snapshot = current.current;
      if (!Object.keys(snapshot.basket).length) return;
      const r = sell(
        db,
        snapshot.id,
        snapshot.basket,
        parseMoney(snapshot.cash),
        parseMoney(snapshot.discount),
      );
      update(emptyCheckout());
      closeScanner();
      setPayment(false);
      setPage("Kassa");
      setReceipt(r);
      setReceiptOpen(true);
      refresh();
      Keyboard.dismiss();
    } catch (e) {
      Alert.alert(
        "Savdo saqlanmadi",
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      saleLock.current = false;
    }
  }
  async function output(kind: "print" | "share" | "bluetooth") {
    if (!receipt || printLock.current) return;
    printLock.current = true;
    setBusy(true);
    try {
      if (kind === "bluetooth") {
        if (!printer) throw Error("Printer tanlanmagan");
        await printBluetooth(printer, receipt);
        Alert.alert(
          "Chek yuborildi",
          "Printer qog‘ozini tekshiring. Savdo saqlangan.",
        );
      } else
        await (kind === "print"
          ? printReceipt(receipt)
          : shareReceipt(receipt));
    } catch {
      Alert.alert(
        "Chek chiqarilmadi",
        "Savdo saqlangan. Hisobotdan chekni qayta ochishingiz mumkin.",
      );
    } finally {
      setBusy(false);
      printLock.current = false;
    }
  }
  const dates = dailyReports(sales, returns, expenseList);
  const report = dates.find((d) => d.date === reportDate) ?? dates[0];
  const inv = inventorySummary(items);
  function archive(p: Product) {
    Alert.alert(
      "Mahsulotni arxivlash",
      p.name + " faol ro‘yxatdan olinadi. Savdo tarixi saqlanadi.",
      [
        { text: "Bekor qilish", style: "cancel" },
        {
          text: "Arxivlash",
          style: "destructive",
          onPress: () =>
            attempt(() => {
              if (current.current.basket[p.code])
                throw Error("Avval mahsulotni savatdan oling");
              archiveProduct(db, p.code);
              refresh();
            }),
        },
      ],
    );
  }
  const returned = (r: Receipt, p: Product) =>
    returns
      .filter((x) => x.sale_id === r.id && x.code === p.code)
      .reduce((a, x) => a + x.quantity, 0);
  function openReceipt(r: Receipt) {
    setReceipt(r);
    setReceiptOpen(true);
  }
  let quote: number | undefined;
  if (returnLine) {
    try {
      quote = returnQuote(
        returnLine.receipt,
        returnLine.product.code,
        returned(returnLine.receipt, returnLine.product),
        parseMoney(returnQty),
      ).amount;
    } catch {}
  }
  const qr = receipt ? receiptQR(receipt) : undefined;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={s.content}
          >
            <View style={s.row}>
              <Text style={s.brand}>TEZKASSA</Text>
              <Button
                small
                tone="light"
                title="⚙ Sozlamalar"
                onPress={() => navigate("Sozlamalar")}
              />
            </View>
            <Text style={s.title}>{page}</Text>
            {page === "Kassa" && (
              <>
                <View style={s.hero}>
                  <Text style={{ color: "#b8dacf", fontSize: 14 }}>
                    SAVAT / {lines.length} xil mahsulot
                  </Text>
                  <Text style={s.heroAmount}>{money(total)}</Text>
                  {camera ? (
                    <>
                      <View style={s.camera}>
                        <CameraView
                          style={StyleSheet.absoluteFill}
                          barcodeScannerSettings={{
                            barcodeTypes: [
                              "ean13",
                              "ean8",
                              "upc_a",
                              "upc_e",
                              "code128",
                            ],
                          }}
                          onBarcodeScanned={
                            armed ? ({ data }) => scanned(data) : undefined
                          }
                        />
                        <View pointerEvents="none" style={s.scanFrame} />
                      </View>
                      <View style={s.row}>
                        <View style={{ flex: 1 }}>
                          <Button
                            tone="dark"
                            title={
                              armed
                                ? "Kodni kameraga qarating"
                                : "Keyingi mahsulotni skanerlash"
                            }
                            disabled={armed}
                            onPress={arm}
                          />
                        </View>
                        <Button
                          tone="light"
                          title="Yopish"
                          onPress={closeScanner}
                        />
                      </View>
                    </>
                  ) : (
                    <Button
                      tone="dark"
                      title="▥  Shtrix-kodni skanerlash"
                      onPress={startScan}
                    />
                  )}
                </View>
                <View style={s.row}>
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={state.query}
                    onChangeText={(query) => patch({ query })}
                    placeholder="Nom yoki shtrix-kod"
                    placeholderTextColor={muted}
                  />
                  <Button
                    tone="light"
                    title="+ Yangi mahsulot"
                    onPress={() =>
                      addForm(/^\d+$/.test(state.query) ? state.query : "")
                    }
                  />
                </View>
                {state.query !== "" && (
                  <View style={s.list}>
                    {filtered.length ? (
                      filtered.map((p) => (
                        <View key={p.code} style={s.listRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={s.bold}>{p.name}</Text>
                            <Text style={s.caption}>
                              {money(p.price)} · {p.stock} dona
                            </Text>
                          </View>
                          <Button
                            small
                            title="+ Savat"
                            disabled={p.stock <= (state.basket[p.code] ?? 0)}
                            onPress={() => {
                              change(p, 1);
                              patch({ query: "" });
                            }}
                          />
                        </View>
                      ))
                    ) : (
                      <Text style={s.caption}>Mahsulot topilmadi.</Text>
                    )}
                  </View>
                )}
                <View style={s.list}>
                  {lines.length === 0 ? (
                    <Text style={s.caption}>
                      Savat bo‘sh. Mahsulotni skanerlang yoki qidiring.
                    </Text>
                  ) : (
                    lines.map((p, i) => (
                      <View
                        key={p.code}
                        style={[
                          s.listRow,
                          i === lines.length - 1 && { borderBottomWidth: 0 },
                        ]}
                      >
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text style={s.caption}>
                            {p.code} · {state.basket[p.code]} dona
                          </Text>
                          <Text style={s.amount}>
                            {money(p.price)} ={" "}
                            {money(p.price * state.basket[p.code])}
                          </Text>
                        </View>
                        <View style={{ gap: 6, alignItems: "flex-end" }}>
                          <View style={s.row}>
                            <Button
                              small
                              tone="neutral"
                              title="−"
                              onPress={() => change(p, -1)}
                            />
                            <Text style={s.bold}>{state.basket[p.code]}</Text>
                            <Button
                              small
                              tone="light"
                              title="+"
                              disabled={p.stock <= state.basket[p.code]}
                              onPress={() => change(p, 1)}
                            />
                          </View>
                          <Button
                            small
                            tone="danger"
                            title="↶ Qaytarish"
                            onPress={() => change(p, -state.basket[p.code])}
                          />
                        </View>
                      </View>
                    ))
                  )}
                </View>
                {!state.query && lines.length === 0 && items.length > 0 && (
                  <View style={s.list}>
                    <Text style={s.bold}>Mahsulotlar</Text>
                    {items.slice(0, 8).map((p) => (
                      <View key={p.code} style={s.listRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text style={s.caption}>
                            {money(p.price)} · {p.stock} dona
                          </Text>
                        </View>
                        <Button
                          small
                          title="+ Savat"
                          disabled={!p.stock}
                          onPress={() => change(p, 1)}
                        />
                      </View>
                    ))}
                  </View>
                )}
              </>
            )}
            {page === "Ombor" && (
              <>
                <View style={s.hero}>
                  <Text style={{ color: "#b8dacf" }}>
                    Ombordagi mahsulotlar
                  </Text>
                  <Text style={s.heroAmount}>{inv.units} dona</Text>
                  <Text style={{ color: "white" }}>
                    {inv.count} xil · Tugagan: {inv.empty.length} · Kam qolgan:{" "}
                    {inv.low.length}
                  </Text>
                  <Text style={{ color: "white" }}>
                    Qoldiq tannarxi: {money(inv.cost)}
                  </Text>
                  <Text style={{ color: "white" }}>
                    Sotish qiymati: {money(inv.retail)}
                  </Text>
                </View>
                <Button title="+ Yangi mahsulot" onPress={() => addForm()} />
                <TextInput
                  style={s.input}
                  placeholder="Nom yoki shtrix-kod"
                  value={state.query}
                  onChangeText={(query) => patch({ query })}
                />
                <View style={s.list}>
                  {filtered.map((p) => (
                    <View key={p.code} style={s.listRow}>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text style={s.bold}>{p.name}</Text>
                        <Text style={s.caption}>
                          {p.code} · {p.stock} dona
                        </Text>
                        <Text style={s.amount}>
                          Sotish: {money(p.price)} · Kelish: {money(p.cost)}
                        </Text>
                        <Text
                          style={{
                            color:
                              p.stock === 0
                                ? "#a34332"
                                : p.stock <= 5
                                  ? "#a06a16"
                                  : green,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {p.stock === 0
                            ? "Tugagan"
                            : p.stock <= 5
                              ? "Kam qolgan"
                              : "Mavjud"}
                        </Text>
                      </View>
                      <View style={{ gap: 6 }}>
                        <Button
                          small
                          tone="light"
                          title="+ Kirim"
                          onPress={() => {
                            incomingLock.current = false;
                            setIncomingQty("");
                            setIncoming(p);
                          }}
                        />
                        {p.stock === 0 ? (
                          <Button
                            small
                            tone="danger"
                            title="Arxivlash"
                            onPress={() => archive(p)}
                          />
                        ) : (
                          <Button
                            small
                            title="+ Savat"
                            disabled={p.stock <= (state.basket[p.code] ?? 0)}
                            onPress={() => {
                              change(p, 1);
                              navigate("Kassa");
                              patch({ query: "" });
                            }}
                          />
                        )}
                      </View>
                    </View>
                  ))}
                  {!filtered.length && (
                    <Text style={s.caption}>Mahsulotlar yo‘q.</Text>
                  )}
                </View>
                <Button
                  tone="neutral"
                  title={
                    (showArchive
                      ? "Arxivni yopish"
                      : "Arxivlangan mahsulotlar") +
                    " (" +
                    archived.length +
                    ")"
                  }
                  onPress={() => setShowArchive(!showArchive)}
                />
                {showArchive && (
                  <View style={s.list}>
                    {archived.map((p) => (
                      <View key={p.code} style={s.listRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text style={s.caption}>{p.code}</Text>
                        </View>
                        <Button
                          small
                          tone="light"
                          title="Tiklash"
                          onPress={() =>
                            attempt(() => {
                              restoreProduct(db, p.code);
                              refresh();
                            })
                          }
                        />
                      </View>
                    ))}
                    {!archived.length && (
                      <Text style={s.caption}>Arxiv bo‘sh.</Text>
                    )}
                  </View>
                )}
              </>
            )}
            {page === "Hisobot" && (
              <>
                <View style={s.row}>
                  <Text style={s.bold}>Kunlik hisobot</Text>
                  <Button
                    small
                    tone="light"
                    title="+ Xarajat"
                    onPress={() => {
                      expenseLock.current = false;
                      setExpenseName("");
                      setExpenseAmount("");
                      setExpenseOpen(true);
                    }}
                  />
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 8 }}
                >
                  {dates.map((d) => (
                    <Button
                      key={d.date}
                      small
                      tone={report.date === d.date ? "green" : "light"}
                      title={
                        d.date === storeDate(Date.now())
                          ? "Bugun · " + d.date
                          : d.date
                      }
                      onPress={() => setReportDate(d.date)}
                    />
                  ))}
                </ScrollView>
                <View style={s.hero}>
                  <Text style={{ color: "#b8dacf" }}>
                    {report.date} · Hisoblangan foyda
                  </Text>
                  <Text style={s.heroAmount}>{money(report.net)}</Text>
                  <Text style={{ color: "white" }}>
                    Yalpi foyda {money(report.gross)}
                  </Text>
                  <Text style={{ color: "#b8dacf", fontSize: 12 }}>
                    Kiritilgan xarajatlardan keyin. Soliq va yozilmagan
                    xarajatlar hisobga olinmagan.
                  </Text>
                </View>
                <View style={s.list}>
                  {[
                    ["Tushum (qaytarishlar chegirilgan)", report.revenue],
                    ["Sotilgan mahsulot tannarxi", report.cost],
                    ["Yalpi foyda", report.gross],
                    ["Kiritilgan xarajatlar", report.expense],
                    ["Hisoblangan foyda", report.net],
                  ].map(([label, value]) => (
                    <View key={label} style={s.row}>
                      <Text style={[s.caption, { flex: 1 }]}>{label}</Text>
                      <Text style={s.bold}>{money(Number(value))}</Text>
                    </View>
                  ))}
                  <Text style={s.caption}>
                    Savdolar: {report.sales.length} · Qaytarishlar:{" "}
                    {report.returns.length}
                  </Text>
                </View>
                <View style={s.list}>
                  <Text style={s.bold}>Ombor holati</Text>
                  <Text style={s.caption}>
                    {inv.units} dona · {inv.count} xil mahsulot
                  </Text>
                  <Text style={s.amount}>
                    Tugagan: {inv.empty.length} · Kam qolgan: {inv.low.length}
                  </Text>
                  {[...inv.empty, ...inv.low].slice(0, 6).map((p) => (
                    <Text
                      key={p.code}
                      style={{
                        fontSize: 13,
                        color: p.stock === 0 ? "#a34332" : "#a06a16",
                      }}
                    >
                      {p.name} — {p.stock} dona
                    </Text>
                  ))}
                  <Button
                    tone="light"
                    title="Omborga o‘tish"
                    onPress={() => navigate("Ombor")}
                  />
                </View>
                <Text style={s.bold}>Savdo tarixi · {report.date}</Text>
                {report.sales.map((r) => (
                  <Pressable
                    key={r.id}
                    onPress={() => openReceipt(r)}
                    style={s.list}
                  >
                    <View style={s.row}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.bold}>{money(r.total)}</Text>
                        <Text style={s.caption}>
                          {new Date(r.time).toLocaleString("uz-UZ", {
                            timeZone: "Asia/Tashkent",
                          })}{" "}
                          · {r.lines.length} xil
                        </Text>
                        <Text style={{ fontSize: 12, color: green }}>
                          Yalpi foyda: {money(r.profit)}
                        </Text>
                      </View>
                      <Text style={{ color: green, fontWeight: "700" }}>
                        Chek ›
                      </Text>
                    </View>
                  </Pressable>
                ))}
                {!report.sales.length && (
                  <Text style={s.caption}>Bu sanada savdo yo‘q.</Text>
                )}
                <Text style={s.bold}>
                  Qaytarishlar · {report.returns.length}
                </Text>
                {report.returns.map((r) => (
                  <View style={s.list} key={r.id}>
                    <Text style={s.bold}>− {money(r.amount)}</Text>
                    <Text style={s.caption}>
                      {r.code} · {r.quantity} dona · Chek {r.sale_id}
                    </Text>
                    <Text style={s.caption}>
                      {new Date(r.time).toLocaleString("uz-UZ", {
                        timeZone: "Asia/Tashkent",
                      })}
                    </Text>
                  </View>
                ))}
                <Text style={s.bold}>
                  Xarajatlar · {report.expenses.length}
                </Text>
                {report.expenses.map((e) => (
                  <View key={e.id} style={s.list}>
                    <Text style={s.bold}>
                      {e.name} · {money(e.amount)}
                    </Text>
                    <Text style={s.caption}>
                      {new Date(e.time).toLocaleString("uz-UZ", {
                        timeZone: "Asia/Tashkent",
                      })}
                    </Text>
                  </View>
                ))}
              </>
            )}
            {page === "Sozlamalar" && (
              <>
                <View style={s.hero}>
                  <Text style={{ color: "#b8dacf" }}>CHEK PRINTERI</Text>
                  <Text style={s.heroAmount}>
                    {printer?.name ?? "Tanlanmagan"}
                  </Text>
                  <Text style={{ color: "white" }}>
                    {directPrinterAvailable
                      ? "Bluetooth Classic (ESC/POS) moduli faol"
                      : "Expo Go: tizim orqali chop etish"}
                  </Text>
                </View>
                <View style={s.list}>
                  <Text style={s.bold}>Bluetooth ulanish</Text>
                  <Text style={s.caption}>
                    Printeringizni yoqing, Android Bluetooth sozlamalarida
                    juftlang, keyin qurilmani shu yerdan tanlang.
                  </Text>
                  <Button
                    tone="light"
                    title="Bluetooth sozlamalarini ochish"
                    onPress={() => runPrinter(openBluetoothSettings)}
                  />
                  {!directPrinterAvailable && (
                    <Text style={s.caption}>
                      Bevosita ESC/POS chop etish uchun TEZKASSA development APK
                      kerak. Expo Go orqali PDF va Android chop etish oynasi
                      ishlaydi.
                    </Text>
                  )}
                  <Button
                    title="Juftlangan qurilmalarni qidirish"
                    disabled={!directPrinterAvailable || printerBusy}
                    onPress={() =>
                      runPrinter(async () => {
                        setDevices(await pairedPrinters());
                        setPrinterStatus("Qurilmalar ro‘yxati yangilandi.");
                      })
                    }
                  />
                  {devices.map((d) => (
                    <View style={s.row} key={d.address}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.bold}>{d.name}</Text>
                        <Text style={s.caption}>{d.address}</Text>
                      </View>
                      <Button
                        small
                        tone="light"
                        disabled={printerBusy}
                        title={
                          printer?.address === d.address
                            ? "Tanlangan"
                            : "Tanlash"
                        }
                        onPress={() =>
                          savePrinter({ ...d, width: printerWidth })
                        }
                      />
                    </View>
                  ))}
                  <Text style={s.bold}>Qog‘oz o‘lchami</Text>
                  <View style={s.row}>
                    {([384, 576] as const).map((width) => (
                      <View key={width} style={{ flex: 1 }}>
                        <Button
                          disabled={printerBusy}
                          tone={printerWidth === width ? "green" : "light"}
                          title={width === 384 ? "58 mm" : "80 mm"}
                          onPress={() => {
                            setPrinterWidth(width);
                            if (printer) savePrinter({ ...printer, width });
                          }}
                        />
                      </View>
                    ))}
                  </View>
                  {printer && (
                    <>
                      <Text style={s.caption}>
                        Tanlangan: {printer.name} · {printer.address}
                      </Text>
                      <Button
                        title="Ulanishni tekshirish"
                        disabled={printerBusy || !directPrinterAvailable}
                        onPress={() =>
                          runPrinter(async () => {
                            await checkPrinter(printer);
                            setPrinterStatus(
                              "Bluetooth SPP ulanishi tekshirildi. Chop etish uchun sinov chekini yuboring.",
                            );
                          })
                        }
                      />
                      <Button
                        tone="light"
                        title="Sinov chekini yuborish"
                        disabled={printerBusy || !directPrinterAvailable}
                        onPress={() =>
                          runPrinter(async () => {
                            await testPrinter(printer);
                            setPrinterStatus(
                              "Sinov cheki yuborildi. Qog‘oz chiqqanini tekshiring.",
                            );
                          })
                        }
                      />
                      <Button
                        tone="neutral"
                        title="Printer tanlovini olib tashlash"
                        disabled={printerBusy}
                        onPress={() => savePrinter(undefined)}
                      />
                    </>
                  )}
                  {printerBusy && (
                    <Text style={s.caption}>Bluetooth amali bajarilmoqda…</Text>
                  )}
                  {!!printerStatus && (
                    <Text style={s.caption}>{printerStatus}</Text>
                  )}
                </View>
                <View style={s.list}>
                  <Text style={s.bold}>Ma’lumotlar</Text>
                  <Text style={s.caption}>
                    Kunlik savdolar, qaytarishlar va ombor ushbu telefondagi
                    SQLite bazasida saqlanadi. Ilovani o‘chirish yoki
                    ma’lumotlarini tozalash ularni yo‘qotishi mumkin. Bulutga
                    zaxiralash hali ulanmagan.
                  </Text>
                </View>
              </>
            )}
          </ScrollView>
          {page === "Kassa" && (
            <View style={s.dock}>
              <View style={s.row}>
                <View>
                  <Text style={s.caption}>Jami</Text>
                  <Text style={s.bold}>{money(subtotal)}</Text>
                </View>
                <Pressable
                  onPress={() => {
                    closeScanner();
                    setDiscountOpen(true);
                  }}
                  disabled={!lines.length}
                >
                  <Text style={s.caption}>Chegirma ✎</Text>
                  <Text style={[s.bold, { color: green }]}>
                    {money(discount)}
                  </Text>
                </Pressable>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={s.caption}>To‘lovga</Text>
                  <Text style={s.bold}>{money(total)}</Text>
                </View>
              </View>
              <View style={s.row}>
                <Pressable onPress={() => navigate("Hisobot")}>
                  <Text style={s.caption}>↶ Mahsulotni qaytarish</Text>
                </Pressable>
                <Text style={{ fontWeight: "800", fontSize: 20, color: ink }}>
                  {money(total)}
                </Text>
              </View>
              <Button
                title="To‘lov va chek  ›"
                disabled={!lines.length}
                onPress={() => {
                  closeScanner();
                  Keyboard.dismiss();
                  setPayment(true);
                }}
              />
            </View>
          )}
          <View style={s.nav}>
            {["Kassa", "Ombor", "Hisobot"].map((t) => (
              <View key={t} style={{ flex: 1 }}>
                <Button
                  title={t}
                  tone={page === t ? "green" : "light"}
                  onPress={() => navigate(t)}
                />
              </View>
            ))}
          </View>
        </KeyboardAvoidingView>
        <Sheet visible={expenseOpen} onClose={() => setExpenseOpen(false)}>
          <Text style={s.title}>Bugungi xarajat</Text>
          <Text style={s.caption}>{storeDate(Date.now())}</Text>
          <TextInput
            style={s.input}
            placeholder="Masalan: ijara, elektr, transport"
            value={expenseName}
            onChangeText={setExpenseName}
          />
          <TextInput
            style={s.input}
            keyboardType="number-pad"
            placeholder="Summa (so‘m)"
            value={expenseAmount}
            onChangeText={setExpenseAmount}
          />
          <Text style={s.caption}>
            Mahsulot kelish tannarxini bu yerga qayta kiritmang.
          </Text>
          <Button
            title="Xarajatni saqlash"
            onPress={() => {
              if (expenseLock.current) return;
              expenseLock.current = true;
              try {
                addExpense(db, newId(), expenseName, parseMoney(expenseAmount));
                setExpenseOpen(false);
                setReportDate(storeDate(Date.now()));
                refresh();
              } catch (e) {
                expenseLock.current = false;
                Alert.alert("Tekshiring", String(e));
              }
            }}
          />
        </Sheet>
        <Sheet visible={!!incoming} onClose={() => setIncoming(undefined)}>
          {incoming && (
            <>
              <Text style={s.title}>Omborga kirim</Text>
              <Text style={s.bold}>{incoming.name}</Text>
              <Text style={s.caption}>
                Hozir: {incoming.stock} dona · Kelish narxi:{" "}
                {money(incoming.cost)}
              </Text>
              <Text style={s.caption}>
                Mavjud kelish narxi bo‘yicha qo‘shimcha dona kiriting.
              </Text>
              <TextInput
                style={s.input}
                placeholder="Kirim soni"
                keyboardType="number-pad"
                value={incomingQty}
                onChangeText={setIncomingQty}
              />
              <Button
                title="Kirimni saqlash"
                onPress={() => {
                  if (incomingLock.current) return;
                  incomingLock.current = true;
                  try {
                    restock(db, incoming.code, parseMoney(incomingQty));
                    setIncoming(undefined);
                    refresh();
                  } catch (e) {
                    incomingLock.current = false;
                    Alert.alert("Kirim saqlanmadi", String(e));
                  }
                }}
              />
            </>
          )}
        </Sheet>
        <Sheet visible={adding} onClose={closeProductForm}>
          <Text style={s.title}>Yangi mahsulot</Text>
          {formCamera ? (
            <>
              <View style={s.camera}>
                <CameraView
                  style={StyleSheet.absoluteFill}
                  barcodeScannerSettings={{
                    barcodeTypes: [
                      "ean13",
                      "ean8",
                      "upc_a",
                      "upc_e",
                      "code128",
                    ],
                  }}
                  onBarcodeScanned={({ data }) => scannedFormCode(data)}
                />
                <View pointerEvents="none" style={s.scanFrame} />
              </View>
              <Text style={s.caption}>
                Mahsulot shtrix-kodini ramkaga qarating.
              </Text>
              <Button
                title="Skanerni yopish"
                tone="neutral"
                onPress={closeFormScanner}
              />
            </>
          ) : (
            <Button
              title={
                form.code
                  ? "▥ Shtrix-kodni qayta skanerlash"
                  : "▥ Shtrix-kodni skanerlash"
              }
              tone="light"
              onPress={openFormScanner}
            />
          )}
          <Text style={s.caption}>
            Kod skanerlanganda avtomatik to‘ladi. Narx va sonni o‘zingiz
            kiriting.
          </Text>
          {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
            <View key={k}>
              <Text style={s.caption}>{labels[k]}</Text>
              <TextInput
                style={s.input}
                keyboardType={k === "name" ? "default" : "number-pad"}
                value={form[k]}
                onChangeText={(v) => setForm((prev) => ({ ...prev, [k]: v }))}
              />
            </View>
          ))}
          <Button
            title="Saqlash"
            onPress={() =>
              attempt(() => {
                if (
                  ![form.cost, form.price, form.stock].every((v) =>
                    /^\d+$/.test(v),
                  )
                )
                  throw Error("Narx va sonni to‘liq kiriting");
                const p = {
                  ...form,
                  cost: parseMoney(form.cost),
                  price: parseMoney(form.price),
                  stock: parseMoney(form.stock),
                };
                add(db, p);
                refresh();
                closeProductForm();
                if (scanAdd && p.stock > 0) {
                  change(p, 1);
                  patch({ query: "" });
                }
              })
            }
          />
        </Sheet>
        <Sheet visible={discountOpen} onClose={() => setDiscountOpen(false)}>
          <Text style={s.title}>Chegirma</Text>
          <Text style={s.caption}>Jami {money(subtotal)}</Text>
          <TextInput
            style={s.input}
            keyboardType="number-pad"
            value={state.discount}
            onChangeText={(v) => {
              if (
                /^\d*$/.test(v) &&
                Number.isSafeInteger(Number(v)) &&
                Number(v) <= subtotal
              )
                patch({ discount: v, cash: "" });
            }}
            placeholder="0 so‘m"
          />
          <Button title="Tasdiqlash" onPress={() => setDiscountOpen(false)} />
        </Sheet>
        <Sheet visible={payment} onClose={() => setPayment(false)}>
          <Text style={s.title}>Naqd to‘lov</Text>
          <Text style={s.bold}>To‘lovga {money(total)}</Text>
          <TextInput
            style={s.input}
            keyboardType="number-pad"
            placeholder="Olingan naqd pul"
            value={state.cash}
            onChangeText={(cash) =>
              patch({ cash: cash.replace(/[^0-9]/g, "") })
            }
          />
          <Button
            tone="light"
            title="Aniq summa"
            onPress={() => patch({ cash: String(total) })}
          />
          <Text style={s.bold}>
            {Number(state.cash) < total
              ? "Yetishmaydi · " + money(total - Number(state.cash))
              : "Qaytim · " + money(Number(state.cash) - total)}
          </Text>
          <Button
            title="Savdoni yakunlash"
            disabled={
              Number(state.cash) < total ||
              !Number.isSafeInteger(Number(state.cash))
            }
            onPress={complete}
          />
        </Sheet>
        <Sheet
          visible={receiptOpen}
          onClose={() => {
            if (!busy) setReceiptOpen(false);
          }}
        >
          {receipt && (
            <>
              <Text style={s.title}>Savdo cheki</Text>
              <Text style={s.caption}>FISKAL CHEK EMAS · № {receipt.id}</Text>
              <Text style={s.caption}>
                {new Date(receipt.time).toLocaleString()}
              </Text>
              {receipt.lines.map((p) => (
                <View key={p.code} style={s.listRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.bold}>{p.name}</Text>
                    <Text style={s.caption}>
                      {p.stock} × {money(p.price)}
                    </Text>
                    {returned(receipt, p) > 0 && (
                      <Text style={s.caption}>
                        Qaytarildi: {returned(receipt, p)} dona
                      </Text>
                    )}
                  </View>
                  <Text style={s.bold}>{money(p.stock * p.price)}</Text>
                </View>
              ))}
              <Text style={s.caption}>
                Jami {money(receipt.subtotal ?? receipt.total)} · Chegirma{" "}
                {money(receipt.discount ?? 0)}
              </Text>
              <Text style={s.title}>{money(receipt.total)}</Text>
              <Text>
                Naqd {money(receipt.cash)} · Qaytim{" "}
                {money(receipt.cash - receipt.total)}
              </Text>
              {qr && (
                <View style={{ alignItems: "center" }}>
                  <Svg
                    width={132}
                    height={132}
                    viewBox={`0 0 ${qr.size} ${qr.size}`}
                  >
                    <Rect width={qr.size} height={qr.size} fill="white" />
                    <Path d={qr.path} fill="black" />
                  </Svg>
                  <Text style={s.caption}>Ichki chek kodi</Text>
                </View>
              )}
              <Button
                title={busy ? "Tayyorlanmoqda…" : "Android orqali chop etish"}
                disabled={busy}
                onPress={() => output("print")}
              />
              {printer && directPrinterAvailable && (
                <Button
                  title={"Bluetooth chop etish · " + printer.name}
                  disabled={busy || printerBusy}
                  onPress={() => output("bluetooth")}
                />
              )}
              <Button
                tone="light"
                title="Printer sozlamalari"
                disabled={busy}
                onPress={() => {
                  setReceiptOpen(false);
                  navigate("Sozlamalar");
                }}
              />
              <Button
                tone="light"
                title="PDF ulashish"
                disabled={busy}
                onPress={() => output("share")}
              />
              <Button
                tone="neutral"
                title="Yangi savdo"
                disabled={busy}
                onPress={() => {
                  setReceiptOpen(false);
                  navigate("Kassa");
                }}
              />
              {page === "Hisobot" &&
                receipt.lines
                  .filter((p) => returned(receipt, p) < p.stock)
                  .map((p) => (
                    <Button
                      key={p.code}
                      tone="danger"
                      title={"Qaytarish · " + p.name}
                      onPress={() => {
                        setReceiptOpen(false);
                        returnLock.current = false;
                        setReturnQty("1");
                        setReturnLine({ receipt, product: p });
                      }}
                    />
                  ))}
            </>
          )}
        </Sheet>
        <Sheet visible={!!returnLine} onClose={() => setReturnLine(undefined)}>
          {returnLine && (
            <>
              <Text style={s.title}>Mahsulotni qaytarish</Text>
              <Text style={s.bold}>{returnLine.product.name}</Text>
              <Text style={s.caption}>
                Qaytarish mumkin:{" "}
                {returnLine.product.stock -
                  returned(returnLine.receipt, returnLine.product)}{" "}
                dona
              </Text>
              <TextInput
                style={s.input}
                value={returnQty}
                keyboardType="number-pad"
                onChangeText={setReturnQty}
              />
              <Text style={s.bold}>
                Naqd qaytarish:{" "}
                {quote === undefined ? "Miqdorni tekshiring" : money(quote)}
              </Text>
              <Button
                disabled={quote === undefined}
                tone="danger"
                title="Pul qaytarildi va mahsulot omborga olindi"
                onPress={() => {
                  if (returnLock.current) return;
                  returnLock.current = true;
                  try {
                    refund(
                      db,
                      newId(),
                      returnLine.receipt.id,
                      returnLine.product.code,
                      parseMoney(returnQty),
                    );
                    refresh();
                    setReturnLine(undefined);
                  } catch (e) {
                    returnLock.current = false;
                    Alert.alert("Qaytarilmadi", String(e));
                  }
                }}
              />
            </>
          )}
        </Sheet>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f4f8f6" },
  content: { padding: 16, gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  brand: { fontSize: 21, fontWeight: "900", color: green, letterSpacing: 1 },
  title: { fontSize: 27, fontWeight: "800", color: ink },
  hero: { backgroundColor: "#183435", borderRadius: 19, padding: 17, gap: 14 },
  heroAmount: {
    fontSize: 30,
    fontWeight: "900",
    color: "white",
    fontVariant: ["tabular-nums"],
  },
  button: { borderRadius: 12, justifyContent: "center", alignItems: "center" },
  caption: { fontSize: 12, color: muted },
  bold: { fontSize: 15, fontWeight: "800", color: ink },
  amount: { fontSize: 12, fontWeight: "600", color: ink },
  input: {
    backgroundColor: "white",
    borderColor: "#dbe4e0",
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 14,
    color: ink,
    minWidth: 0,
  },
  list: { backgroundColor: "white", borderRadius: 18, padding: 14, gap: 8 },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#e6ece9",
  },
  dock: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 10,
    backgroundColor: "white",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    elevation: 6,
  },
  nav: {
    flexDirection: "row",
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: "#f4f8f6",
  },
  camera: {
    height: 180,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#0c2425",
    justifyContent: "center",
    alignItems: "center",
  },
  scanFrame: {
    width: "76%",
    height: 84,
    borderWidth: 2,
    borderColor: "#9cebc4",
    borderRadius: 12,
  },
  overlay: { flex: 1, backgroundColor: "#0009", justifyContent: "flex-end" },
  sheet: {
    maxHeight: "90%",
    padding: 18,
    paddingBottom: 30,
    backgroundColor: "white",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
});
