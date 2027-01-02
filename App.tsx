import {Text, TextInput, LanguageProvider, LanguageSelector} from "./localized-ui";
import { QuickIntake } from "./quick-intake";
import { validateRow, type IntakeRow } from "./intake-core";
import { continuousScanner } from "./scan-gate";
import { getReceiptBrand, receiptWithBrand } from "./receipt-brand";
import { ReceiptBrandEditor, ReceiptBrandHeader } from "./receipt-brand-ui";
import { Platform } from "react-native";
import * as Print from "expo-print";
import {
  amount,
  decimal,
  detail,
  findCode,
  gross,
  low,
  parseQty,
  popular,
  qty as quantityText,
  safeQty,
  sameCode,
  scale,
  scanCode,
  stockText,
  type Unit,
} from "./units";
import { Choices, PackFields, SalePicker, newOptions } from "./selling-ui";
import React, {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import {
  Alert,
  Pressable,
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Modal,
  Keyboard,
  BackHandler,
  AppState,
  Linking,
  Switch,
  ActivityIndicator,
  Image,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { openDatabaseSync, type SQLiteDatabase } from "expo-sqlite";
import Svg, { Path, Rect } from "react-native-svg";
import {
  initialize,
  expiryBatches,
  assignExpiry,
  type ExpiryBatch,
  products,
  add,
  sell,
  refund,
  refunds,
  returnQuote,
  movements,
  writeOff,
  editProduct,
  type StockMovement,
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
import {
  money,
  receiptQR,
  printReceipt,
  printLabel,
  shareReceipt,
} from "./receipt";
import { boundedJob, ensureJobActive } from "./print-job";
import { dailyReports, inventorySummary, storeDate } from "./daily-report";
import { expiryDate, expiryStatus, type ExpiryStatus } from "./expiry";
import { type DashboardPeriod } from "./dashboard";
import {
  Overview,
  BatchRow,
  Tile,
  SectionTitle,
  UIIcon,
  ReceiptPreview,
  sampleReceipt,
  u,
} from "./overview-ui";
import {
  directPrinterAvailable,
  openBluetoothSettings,
  pairedPrinters,
  checkPrinter,
  printBluetooth,
  printLabelBluetooth,
  type PrinterConfig,
  type PrinterDevice,
} from "./printer";
import { reportsCsv, stockCsv, movementsCsv } from "./export-format";
import { shareCsv, shareBackup } from "./data-export";
import {
  initializeCatalog,
  localPhoto,
  catalogPhoto,
  setCatalogPhoto,
  displayedPhoto,
  setProductPhoto,
  gtin,
} from "./photo-store";
import { fetchCatalogPhoto } from "./catalog-service";
import { ProductThumb, PhotoPreview, chooseProductPhoto } from "./photo-ui";
import { AuthGateway, OwnerTeam, type StoreSessionProps } from "./account-ui";
import { storeDatabaseName } from "./account-types";
import {
  uploadCloudBackup,
  restoreCloudBackup,
  importLegacy,
} from "./cloud-data";
const storeDbs = new Map<string, SQLiteDatabase>();
function getStoreDb(id: string) {
  const existing = storeDbs.get(id);
  if (existing) return existing;
  const db = openDatabaseSync(storeDatabaseName(id));
  initialize(db);
  const marker = getSetting(db, "store_id");
  if (marker && marker !== id) {
    db.closeSync();
    throw Error("Do‘kon bazasi mos emas.");
  }
  if (!marker) setSetting(db, "store_id", id);
  storeDbs.set(id, db);
  return db;
}
const catalogDb = openDatabaseSync("tezkassa-catalog-images.db");
initializeCatalog(catalogDb);

const green = "#087F5B",
  ink = "#1b3031",
  muted = "#62706f";
const blank = {
  code: "",
  name: "",
  cost: "",
  price: "",
  stock: "",
  expiry: "",
};
const labels = {
  code: "Shtrix-kod",
  name: "Mahsulot nomi",
  cost: "Kelish narxi",
  price: "Sotish narxi",
  stock: "Soni (dona)",
  expiry: "Yaroqlilik muddati (ixtiyoriy, YYYY-MM-DD)",
};
function history(db: SQLiteDatabase) {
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
  return (
    <LanguageProvider><AuthGateway
      renderStore={(props) => (
        <StoreApp
          key={props.grant.id + ":" + props.email + ":" + props.grant.role}
          {...props}
        />
      )}
    /></LanguageProvider>
  );
}
function StoreApp({
  grant,
  email,
  offline,
  onLogout,
  onSwitch,
}: StoreSessionProps) {
  const [db] = useState(() => getStoreDb(grant.id));
  const isOwner = grant.role === "owner";
  const [brandRevision, setBrandRevision] = useState(0);
  const brandedSample = useMemo(
    () =>
      receiptWithBrand(
        db,
        { ...sampleReceipt, brand: getReceiptBrand(db, grant.name) },
        grant.name,
      ),
    [db, grant.name, brandRevision],
  );
  const readPhoto = useCallback(
    (code: string) => displayedPhoto(db, catalogDb, code),
    [db],
  );
  const [cloudBusy, setCloudBusy] = useState(false);
  const cloudLock = useRef(false);
  const [items, setItems] = useState(() => products(db));
  const [quickIntake, setQuickIntake] = useState(false);
  const [sales, setSales] = useState(() => history(db));
  const [returns, setReturns] = useState(() => refunds(db));
  const [page, setPage] = useState("Kassa");
  const [photoRevision, setPhotoRevision] = useState(0);
  const [catalogAuto, setCatalogAuto] = useState(
    () => getSetting(db, "catalogAuto") !== "off",
  );
  const catalogAutoRef = useRef(catalogAuto);
  const [photoMessages, setPhotoMessages] = useState<Record<string, string>>(
    {},
  );
  const lookupPending = useRef(new Set<string>());
  const lastLookup = useRef(0);
  const lookupChain = useRef<Promise<void>>(Promise.resolve());
  const noImageUntil = useRef(new Map<string, number>());
  const [lastScanned, setLastScanned] = useState("");
  const [photoTarget, setPhotoTarget] = useState<Product>();
  const [photoDraft, setPhotoDraft] = useState<string | undefined>();
  const [photoHidden, setPhotoHidden] = useState(false);
  const [formPhoto, setFormPhoto] = useState<{ code: string; data: string }>();
  const [photoPickBusy, setPhotoPickBusy] = useState(false);
  const photoPickLock = useRef(false);
  const photoJob = useRef(0);
  const [stockLimit, setStockLimit] = useState(40);
  const [searchLimit, setSearchLimit] = useState(30);
  const [expiryLimit, setExpiryLimit] = useState(40);
  function photoMessage(code: string, message: string) {
    setPhotoMessages((old) => ({ ...old, [code]: message }));
  }
  function lookupPhoto(code: string, manual = false) {
    if (!manual && !catalogAuto) return;
    const key = gtin(code);
    if (!key) {
      if (manual)
        photoMessage(
          code,
          "Mahalliy kod. Kamera yoki galereyadan rasm qo‘shing.",
        );
      return;
    }
    const own = localPhoto(db, code);
    if (!manual && (own?.data || own?.hide_catalog)) return;
    if (catalogPhoto(catalogDb, code)) {
      photoMessage(code, "Katalog rasmi mavjud.");
      return;
    }
    if (!manual && (noImageUntil.current.get(key) ?? 0) > Date.now()) return;
    if (lookupPending.current.has(key)) return;
    if (lookupPending.current.size >= 15) {
      if (manual)
        photoMessage(
          code,
          "Qidiruv band. Birozdan so‘ng qayta urinib ko‘ring.",
        );
      return;
    }
    lookupPending.current.add(key);
    photoMessage(code, "Katalogdan rasm qidirilmoqda…");
    lookupChain.current = lookupChain.current
      .catch(() => {})
      .then(async () => {
        try {
          const delay = Math.max(0, 1100 - (Date.now() - lastLookup.current));
          if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
          if (!manual && !catalogAutoRef.current) {
            photoMessage(code, "Avtomatik qidiruv o‘chirilgan.");
            return;
          }
          lastLookup.current = Date.now();
          const result = await boundedJob(
            (signal) => fetchCatalogPhoto(code, signal),
            9000,
          );
          if (result) {
            setCatalogPhoto(catalogDb, code, result.data, result.url);
            setPhotoRevision((n) => n + 1);
            photoMessage(
              code,
              "Katalog rasmi topildi. Qadoqqa mosligini tekshiring.",
            );
          } else {
            noImageUntil.current.set(key, Date.now() + 3600000);
            photoMessage(
              code,
              "Katalogda rasm topilmadi. O‘zingiz surat qo‘shing.",
            );
          }
        } catch {
          noImageUntil.current.set(key, Date.now() + 60000);
          photoMessage(
            code,
            "Internetdan rasm yuklanmadi. Savdoni davom ettirishingiz mumkin.",
          );
        } finally {
          lookupPending.current.delete(key);
        }
      });
  }
  function openPhoto(p: Product) {
    if (!isOwner) return;
    closeScanner();
    closeExpiryScanner();
    photoJob.current++;
    const own = localPhoto(db, p.code);
    setPhotoDraft(own?.data ?? undefined);
    setPhotoHidden(!!own?.hide_catalog);
    setPhotoTarget(p);
  }
  function closePhoto() {
    photoJob.current++;
    setPhotoTarget(undefined);
  }
  async function pickPhoto(
    mode: "camera" | "gallery",
    target: "form" | "existing",
    code: string,
  ) {
    if (photoPickLock.current || !/^\d{1,32}$/.test(code)) return;
    photoPickLock.current = true;
    const job = ++photoJob.current;
    setPhotoPickBusy(true);
    closeScanner();
    closeFormScanner();
    Keyboard.dismiss();
    try {
      const data = await chooseProductPhoto(mode);
      if (data && job === photoJob.current) {
        if (target === "form") setFormPhoto({ code, data });
        else {
          setPhotoDraft(data);
          setPhotoHidden(false);
        }
      }
    } catch (e) {
      if (job === photoJob.current)
        Alert.alert(
          "Rasm olinmadi",
          e instanceof Error ? e.message : String(e),
        );
    } finally {
      photoPickLock.current = false;
      setPhotoPickBusy(false);
    }
  }
  function thumb(p: Product, size = 58) {
    return (
      <ProductThumb
        code={p.code}
        size={size}
        revision={photoRevision}
        read={readPhoto}
        onPress={isOwner ? () => openPhoto(p) : undefined}
      />
    );
  }
  const [today, setToday] = useState(() => storeDate(Date.now()));
  useEffect(() => {
    const timer = setInterval(() => setToday(storeDate(Date.now())), 30000);
    return () => clearInterval(timer);
  }, []);
  const [period, setPeriod] = useState<DashboardPeriod>(1);
  const [batches, setBatches] = useState(() => expiryBatches(db));
  const [expiryFilter, setExpiryFilter] = useState<"all" | ExpiryStatus>("all");
  const [expiryQuery, setExpiryQuery] = useState("");
  const [batchEdit, setBatchEdit] = useState<ExpiryBatch>();
  const [batchDate, setBatchDate] = useState("");
  const [batchQty, setBatchQty] = useState("");
  const [expiryCamera, setExpiryCamera] = useState(false);
  const expiryScanLock = useRef(true);
  const expiryRequest = useRef(0);
  const [stockFilter, setStockFilter] = useState<"all" | "low" | "empty">(
    "all",
  );
  const [incomingDate, setIncomingDate] = useState("");
  const [refundDate, setRefundDate] = useState("");
  const [removeBatch, setRemoveBatch] = useState<ExpiryBatch>();
  const expiredCount = batches.filter(
    (b) => expiryStatus(b.date, today) === "expired",
  ).length;
  const soonCount = batches.filter(
    (b) => expiryStatus(b.date, today) === "soon",
  ).length;
  const expiryRows = batches.filter(
    (b) =>
      (expiryFilter === "all" ||
        expiryStatus(b.date, today) === expiryFilter) &&
      (b.name.toLowerCase().includes(expiryQuery.toLowerCase()) ||
        b.code.includes(expiryQuery)),
  );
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
  const incomingId = useRef("");
  const [showArchive, setShowArchive] = useState(false);
  const [stockHistory, setStockHistory] = useState(() => movements(db));
  const [historyFilter, setHistoryFilter] = useState("");
  const [historyLimit, setHistoryLimit] = useState(50);
  const [remove, setRemove] = useState<Product>();
  const [removeQty, setRemoveQty] = useState("");
  const [removeReason, setRemoveReason] = useState("");
  const [removeArchive, setRemoveArchive] = useState(false);
  const removeId = useRef("");
  const removeLock = useRef(false);
  const [editing, setEditing] = useState<Product>();
  const [editForm, setEditForm] = useState({ name: "", price: "", cost: "" });
  const editLock = useRef(false);
  const [exportBusy, setExportBusy] = useState(false);
  const exportLock = useRef(false);
  async function runExport(action: () => Promise<void>) {
    if (exportLock.current) return;
    exportLock.current = true;
    setExportBusy(true);
    try {
      await action();
    } catch (e) {
      Alert.alert(
        "Fayl chiqarilmadi",
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      exportLock.current = false;
      setExportBusy(false);
    }
  }
  function openRemove(p: Product, batch?: ExpiryBatch) {
    setRemoveBatch(batch);
    if (!p.stock) {
      archive(p);
      return;
    }
    removeLock.current = false;
    removeId.current = newId();
    setRemoveQty(batch ? decimal(batch, batch.quantity) : "");
    setRemoveReason(
      batch && expiryStatus(batch.date, today) === "expired"
        ? "Muddati o‘tgan"
        : "",
    );
    setRemoveArchive(false);
    setRemove(p);
  }
  function saveRemoval() {
    if (!remove || removeLock.current) return;
    const p = remove;
    const qty = safeQty(p, removeQty);
    const reason = removeReason.trim();
    const archiveAll = removeArchive;
    const id = removeId.current;
    if (
      !Number.isSafeInteger(qty) ||
      qty <= 0 ||
      qty > (removeBatch?.quantity ?? p.stock) ||
      !reason ||
      (archiveAll && qty !== p.stock)
    ) {
      Alert.alert("Tekshiring", "To‘g‘ri miqdor va sababni kiriting.");
      return;
    }
    Alert.alert(
      "Hisobdan chiqarish",
      quantityText(p, qty) +
        " " +
        p.name +
        " · tannarx " +
        money(amount(p, qty, p.cost)) +
        (archiveAll ? " · mahsulot arxivlanadi." : ""),
      [
        { text: "Bekor qilish", style: "cancel" },
        {
          text: "Tasdiqlash",
          style: "destructive",
          onPress: () => {
            if (removeLock.current) return;
            removeLock.current = true;
            try {
              if (
                (current.current.basket[p.code] ?? 0) > p.stock - qty ||
                (archiveAll && current.current.basket[p.code])
              )
                throw Error(
                  "Avval mahsulotni kassadagi savatdan olib tashlang",
                );
              writeOff(
                db,
                id,
                p.code,
                qty,
                reason,
                archiveAll,
                removeBatch?.date,
              );
              setRemove(undefined);
              refresh();
            } catch (e) {
              removeLock.current = false;
              Alert.alert("Saqlanmadi", String(e));
            }
          },
        },
      ],
    );
  }
  function openEdit(p: Product) {
    editLock.current = false;
    setEditForm({ name: p.name, price: String(p.price), cost: p.costPending ? "" : String(p.cost) });
    setEditPack({
      ...newOptions,
      kind: p.packKind || "dona",
      size: String(p.packSize || ""),
      code: p.packCode || "",
      price: String(p.packPrice || ""),
    });
    setCategory(p.category || "");
    setFavorite(!!p.favorite);
    setEditing(p);
  }
  function openHistory(code = "") {
    setHistoryFilter(code);
    setHistoryLimit(50);
    navigate("Ombor tarixi");
  }

  const ios = Platform.OS === "ios";
  const [air, setAir] = useState<Print.Printer | undefined>(() => {
    if (!ios) return;
    try {
      const a = JSON.parse(getSetting(db, "airPrint") || "null");
      if (a && typeof a.name === "string" && typeof a.url === "string" && a.url)
        return a;
    } catch {}
  });
  function selectAir(value?: Print.Printer) {
    setSetting(db, "airPrint", JSON.stringify(value ?? null));
    setAir(value);
    setPrinterStatus(
      value
        ? "Printer tanlandi. Sinov chekini chiqaring."
        : "Printer tanlovi bekor qilindi.",
    );
  }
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
    printer?.width ?? (getSetting(db, "printerWidth") === "576" ? 576 : 384),
  );
  const [printerBusy, setPrinterBusy] = useState(false);
  const [printerStatus, setPrinterStatus] = useState("");
  const [printerVerified, setPrinterVerified] = useState(false);
  const printerLock = useRef(false);
  const waitingPair = useRef(false);
  const [printerListOpened, setPrinterListOpened] = useState(false);
  const runPrinter = async (action: (signal: AbortSignal) => Promise<void>) => {
    if (printerLock.current || printLock.current) return;
    printerLock.current = true;
    setPrinterBusy(true);
    setPrinterStatus("");
    try {
      await boundedJob(action, 35000);
    } catch (e) {
      setPrinterVerified(false);
      setPrinterStatus(e instanceof Error ? e.message : String(e));
    } finally {
      printerLock.current = false;
      setPrinterBusy(false);
    }
  };
  function label(item: Product) {
    if (!isOwner || printerLock.current || printLock.current) return;
    void runPrinter(async (signal) => {
      try {
        if (directPrinterAvailable && printer)
          await printLabelBluetooth(printer, item, signal);
        else
          await printLabel(
            item,
            printerWidth === 576 ? 80 : 58,
            signal,
            air?.url,
          );
        ensureJobActive(signal);
        Alert.alert("QR yorliq", "Chop etish so‘rovi yuborildi.");
      } catch (e) {
        if (!signal.aborted) Alert.alert("Yorliq chiqarilmadi", String(e));
      }
    });
  }
  function refreshPrinterList() {
    setPrinterListOpened(true);
    void runPrinter(async (signal) => {
      const found = await pairedPrinters(signal);
      ensureJobActive(signal);
      setDevices(found);
      setPrinterStatus(
        found.length
          ? "Printer nomini tanlab Ulanish tugmasini bosing."
          : "Qurilma topilmadi. Android Bluetooth sozlamalarida printeringizni juftlang.",
      );
    });
  }
  useEffect(() => {
    if (page !== "Chek printeri" || !directPrinterAvailable) return;
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active" && waitingPair.current) {
        waitingPair.current = false;
        refreshPrinterList();
      }
    });
    return () => sub.remove();
  }, [page]);
  function connectSelected(d: PrinterDevice) {
    void runPrinter(async (signal) => {
      const config = { ...d, width: printerWidth };
      await checkPrinter(config, signal);
      ensureJobActive(signal);
      setSetting(db, "printer", JSON.stringify(config));
      setSetting(db, "printerWidth", String(config.width));
      setPrinter(config);
      setPrinterVerified(true);
      setPrinterStatus(
        "Bluetooth ulanishi tekshirildi. Endi sinov chekini chiqarib ko‘ring.",
      );
    });
  }
  function savePrinter(value: PrinterConfig | undefined) {
    attempt(() => {
      setSetting(db, "printer", JSON.stringify(value ?? null));
      if (value) setSetting(db, "printerWidth", String(value.width));
      setPrinter(value);
      setPrinterVerified(false);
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
  const [category, setCategory] = useState("");
  const [favorite, setFavorite] = useState(false);
  function groupFields() {
    return (
      <View style={{ gap: 8 }}>
        <Text style={s.caption}>Kategoriya (ixtiyoriy)</Text>
        <TextInput
          style={s.input}
          value={category}
          maxLength={50}
          placeholder="Masalan, Mevalar"
          onChangeText={setCategory}
        />
        <View style={s.row}>
          <Text style={s.bold}>Tez tanlashga qo‘shish</Text>
          <Switch
            accessibilityLabel="Tez tanlashga qo‘shish"
            value={favorite}
            onValueChange={setFavorite}
          />
        </View>
      </View>
    );
  }
  const [editPack, setEditPack] = useState(newOptions);
  const [opt, setOpt] = useState(newOptions);
  const scanPack = useRef(false);
  const [inPack, setInPack] = useState(false);
  const [picking, setPicking] = useState<{ p: Product; subtract: boolean }>();
  const [form, setForm] = useState(blank);
  const [adding, setAdding] = useState(false);
  const [formCamera, setFormCamera] = useState(false);
  const formScanLock = useRef(true);
  const formScanRequest = useRef(0);
  const [scanAdd, setScanAdd] = useState(false);
  const [camera, setCamera] = useState(false);
  const scanGate = useRef(continuousScanner());
  const scanLock = useRef(true);
  const scanRequest = useRef(0);
  const scanOpening = useRef(false);
  const [scanStatus, setScanStatus] = useState("");
  const [permission, request] = useCameraPermissions();
  const [payment, setPayment] = useState(false);
  const [discountOpen, setDiscountOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt>();
  const [receiptOrigin, setReceiptOrigin] = useState<"Kassa" | "Hisobot">(
    "Kassa",
  );
  const [settingsFromReceipt, setSettingsFromReceipt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [printStatus, setPrintStatus] = useState("");
  const printLock = useRef(false);
  const activePrint = useRef<AbortController | undefined>(undefined);
  const activeReceipt = useRef<string | undefined>(undefined);
  const saleLock = useRef(false);
  const [returnLine, setReturnLine] = useState<{
    receipt: Receipt;
    product: Product;
  }>();
  const [returnQty, setReturnQty] = useState("1");
  const returnLock = useRef(false);
  const lines = items.filter((p) => state.basket[p.code] > 0);
  const subtotal = lines.reduce(
    (a, p) => a + gross(p, state.basket[p.code], state.packs?.[p.code] || 0),
    0,
  );
  const discount = Number(state.discount) || 0,
    total = subtotal - discount;
  useEffect(() => {
    setStockLimit(40);
    setSearchLimit(30);
  }, [state.query, stockFilter]);
  useEffect(() => setExpiryLimit(40), [expiryQuery, expiryFilter]);
  const filtered = items.filter(
    (p) =>
      p.name.toLowerCase().includes(state.query.trim().toLowerCase()) ||
      !!p.category?.toLowerCase().includes(state.query.trim().toLowerCase()) ||
      p.code.includes(state.query) ||
      !!p.packCode?.includes(state.query),
  );
  function attempt(fn: () => void) {
    try {
      fn();
    } catch (e) {
      Alert.alert("Tekshiring", e instanceof Error ? e.message : String(e));
    }
  }
  function intakeSave(row: IntakeRow, done: string[]) {
    if (!isOwner) throw Error("Faqat do‘kon egasi kirim qo‘sha oladi");
    if (cloudLock.current) throw Error("Zaxira amali tugashini kuting");
    const check=validateRow(row,[...products(db),...archivedProducts(db)],done);
    if(check.previous){
      if(!check.qty)throw Error("Mavjud mahsulotga kirim soni musbat bo‘lishi kerak");
      restock(db,check.previous.code,check.qty);
    }else{
      add(db,{code:row.code,name:row.name,price:check.price,cost:check.cost??0,
        costPending:check.cost===undefined?1:0,stock:check.qty,category:row.category,
        unit:"dona"}, "", row.photo);
      if(!row.photo)lookupPhoto(row.code);
    }
    refresh();
    setPhotoRevision(n=>n+1);
  }
  function refresh() {
    setItems(products(db));
    setSales(history(db));
    setReturns(refunds(db));
    setArchived(archivedProducts(db));
    setExpenseList(expenses(db));
    setStockHistory(movements(db));
    setBatches(expiryBatches(db));
    setToday(storeDate(Date.now()));
  }
  const best = React.useMemo(
    () => popular(items, sales, returns),
    [items, sales, returns],
  );
  function chooseSale(p: Product, subtract = false) {
    if (scale(p) > 1 || (!subtract && p.packSize)) {
      closeScanner();
      setPicking({ p, subtract });
      return;
    }
    const k = current.current.packs?.[p.code] || 0;
    if (subtract && k && current.current.basket[p.code] === k * p.packSize!)
      change(p, -p.packSize!, -1);
    else change(p, subtract ? -1 : 1);
  }
  function change(p: Product, n: number, k = 0, fromScanner = false) {
    try {
      if (
        n > 0 &&
        batches.some(
          (b) =>
            b.code === p.code &&
            expiryStatus(b.date, storeDate(Date.now())) === "expired",
        )
      )
        throw Error("Muddati o‘tgan partiya bor. Omborda tekshiring.");
      const next = changeQuantity(current.current, p, n, k);
      gross(p, next.basket[p.code] || 0, next.packs?.[p.code] || 0);
      update(next);
      if (n > 0) lookupPhoto(p.code);
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      if (fromScanner) setScanStatus(message);
      else Alert.alert("Tekshiring", message);
      return false;
    }
  }
  function closeScanner() {
    scanRequest.current++;
    scanOpening.current = false;
    scanLock.current = true;
    scanGate.current.reset();
    setCamera(false);
    setScanStatus("");
  }
  function closeExpiryScanner() {
    expiryRequest.current++;
    expiryScanLock.current = true;
    setExpiryCamera(false);
  }
  async function startExpiryScan() {
    const generation = ++expiryRequest.current;
    Keyboard.dismiss();
    try {
      const granted = permission?.granted || (await request()).granted;
      if (generation !== expiryRequest.current) return;
      if (!granted) {
        Alert.alert(
          "Kamera ruxsati kerak",
          "Kod yoki nomni qidiruvga kiriting.",
        );
        return;
      }
      expiryScanLock.current = false;
      setExpiryCamera(true);
    } catch {
      if (generation === expiryRequest.current) Alert.alert("Kamera ochilmadi");
    }
  }
  function scanExpiry(data: string) {
    if (expiryScanLock.current) return;
    closeExpiryScanner();
    if (!/^\d{1,32}$/.test(data)) {
      Alert.alert(
        "Mahsulot kodi aniqlanmadi. Shtrix-kod yoki GTIN ni skanerlang.",
      );
      return;
    }
    setExpiryFilter("all");
    data = findCode(items, data)?.code ?? data;
    setExpiryQuery(data);
    if (!batches.some((b) => b.code === data))
      Alert.alert(
        "Qoldiq topilmadi",
        "Omborda bu kod bo‘yicha mavjud partiya yo‘q.",
      );
  }
  function openBatch(b: ExpiryBatch) {
    setBatchEdit(b);
    setBatchDate(b.date);
    setBatchQty(decimal(b, b.quantity));
  }
  function navigate(tab: string) {
    if (
      !isOwner &&
      !["Kassa", "Chek", "Sozlamalar", "Chek printeri"].includes(tab)
    )
      return;
    closeScanner();
    closeExpiryScanner();
    Keyboard.dismiss();
    setToday(storeDate(Date.now()));
    if (tab === "Chek printeri" && page === "Chek")
      setSettingsFromReceipt(true);
    else if (tab !== "Chek printeri") setSettingsFromReceipt(false);
    if (tab === "Ombor") setStockFilter("all");
    setPage(tab);
  }
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!scanLock.current) {
        closeScanner();
        return true;
      }
      if (page === "Chek") {
        navigate(receiptOrigin);
        return true;
      }
      if (page === "Chek printeri") {
        navigate(settingsFromReceipt ? "Chek" : "Sozlamalar");
        return true;
      }
      if (page === "Xodimlar") {
        navigate("Sozlamalar");
        return true;
      }
      if (page === "Yaroqlilik muddati" || page === "Ombor tarixi") {
        navigate("Ombor");
        return true;
      }
      return false;
    });
    return () => listener.remove();
  }, [page, receiptOrigin, settingsFromReceipt]);

  function closeFormScanner() {
    formScanRequest.current++;
    formScanLock.current = true;
    setFormCamera(false);
  }
  function closeProductForm() {
    photoJob.current++;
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
    if (scanPack.current) {
      scanPack.current = false;
      setOpt((prev) => ({ ...prev, code: data }));
      return;
    }
    const known = findCode([...items, ...archived], data);
    if (known) {
      Alert.alert(
        "Mahsulot omborda mavjud",
        known.name +
          " · " +
          quantityText(known, known.stock) +
          ". Qo‘shimcha kirim uchun «+ Kirim»ni tanlang.",
      );
      return;
    }
    photoJob.current++;
    setFormPhoto(undefined);
    setForm((prev) => ({ ...prev, code: data }));
    lookupPhoto(data);
  }
  function addForm(code = "", fromScan = false) {
    if (!isOwner) {
      Alert.alert(
        "Mahsulot topilmadi",
        "Yangi mahsulotni do‘kon egasi kiritadi.",
      );
      return;
    }
    closeScanner();
    closeFormScanner();
    photoJob.current++;
    setFormPhoto(undefined);
    setCategory("");
    setFavorite(false);
    setOpt(newOptions);
    scanPack.current = false;
    setForm({ ...blank, code });
    if (code) lookupPhoto(code);
    setScanAdd(fromScan);
    setAdding(true);
  }
  async function startScan() {
    if (scanOpening.current || !scanLock.current) return;
    scanOpening.current = true;
    const generation = ++scanRequest.current;
    try {
      const granted = permission?.granted || (await request()).granted;
      if (generation !== scanRequest.current) return;
      if (granted) {
        Keyboard.dismiss();
        scanGate.current.reset();
        scanLock.current = false;
        setScanStatus("Kodni kameraga qarating");
        setCamera(true);
      } else
        Alert.alert(
          "Kamera ruxsati kerak",
          "Mahsulotni qidiruv orqali ham qo‘shish mumkin.",
        );
    } catch {
      if (generation === scanRequest.current) Alert.alert("Kamera ochilmadi");
    } finally {
      if (generation === scanRequest.current) scanOpening.current = false;
    }
  }
  function scanned(code: string, type: string) {
    if (scanLock.current) return;
    if (!/^\d{1,32}$/.test(code)) {
      if (!scanGate.current.accept("invalid:" + code)) return;
      setScanStatus("Shtrix-kod yoki GTIN ni skanerlang.");
      return;
    }
    const p = findCode(items, code);
    const pack = !!p && sameCode(p.packCode || "", code);
    // Canonicalize equivalent UPC/EAN representations before throttling.
    if (
      !scanGate.current.accept(
        p ? p.code + (pack ? ":pack" : ":unit") : "unknown:" + code,
      )
    )
      return;
    if (p) {
      if (scale(p) > 1) {
        // Quantity entry for weighed goods remains intentional.
        chooseSale(p);
        setLastScanned(p.code);
        return;
      }
      const ok = pack ? change(p, p.packSize!, 1, true) : change(p, 1, 0, true);
      if (ok) {
        setLastScanned(p.code);
        setScanStatus("✓ " + p.name + " · Savatga qo‘shildi");
        patch({ query: "" });
      }
    } else if (type === "qr" || type === "datamatrix" || !isOwner)
      setScanStatus("Kod omborda yo‘q. Do‘kon egasiga murojaat qiling.");
    else {
      // Unknown barcode must be registered before a sale.
      addForm(code, true);
    }
  }
  function accountExit(action: () => void) {
    if (cloudLock.current) return;
    if (Object.values(current.current.basket).some((n) => n > 0)) {
      Alert.alert(
        "Savat saqlanmagan",
        "Hisobdan chiqsangiz, joriy savat tozalanadi. Saqlangan savdolar qoladi.",
        [
          { text: "Bekor", style: "cancel" },
          { text: "Davom etish", onPress: action },
        ],
      );
    } else action();
  }
  async function cloudAction(action: "upload" | "restore" | "legacy") {
    if (!isOwner || cloudLock.current) return;
    if (Object.values(current.current.basket).some((n) => n > 0)) {
      Alert.alert("Avval savatni yakunlang yoki tozalang.");
      return;
    }
    cloudLock.current = true;
    setCloudBusy(true);
    try {
      if (action === "upload") {
        await uploadCloudBackup(db, grant.id);
        Alert.alert("Tayyor", "Do‘konning bulut zaxirasi saqlandi.");
      } else {
        if (action === "restore") await restoreCloudBackup(db, grant.id);
        else await importLegacy(db, grant.id);
        refresh();
        update(emptyCheckout());
        setLastScanned("");
        setPhotoRevision((n) => n + 1);
        setBrandRevision((n) => n + 1);
        setPrinter(undefined);
        setAir(undefined);
        setPrinterWidth(384);
        setPrinterVerified(false);
        setPrinterStatus("");
        const enabled = getSetting(db, "catalogAuto") !== "off";
        setCatalogAuto(enabled);
        catalogAutoRef.current = enabled;
        Alert.alert("Tayyor", "Ma’lumotlar tiklandi. Printerni qayta sozlang.");
      }
    } catch (e) {
      Alert.alert(
        "Amal bajarilmadi",
        e instanceof Error ? e.message : String(e),
      );
    } finally {
      cloudLock.current = false;
      setCloudBusy(false);
    }
  }
  function confirmCloud(action: "upload" | "restore" | "legacy") {
    const message =
      action === "upload"
        ? "Bulutdagi oldingi zaxira shu do‘konning hozirgi nusxasi bilan almashtiriladi."
        : action === "restore"
          ? "Faqat bo‘sh do‘kon bazasiga bulutdagi oxirgi nusxa tiklanadi."
          : "Eski 0.8 ma’lumotlari aynan shu do‘konniki ekanini tasdiqlang. Eski baza o‘chirilmaydi, boshqa do‘konga ko‘chirish bloklanadi.";
    Alert.alert("Tasdiqlang", message, [
      { text: "Bekor", style: "cancel" },
      { text: "Davom etish", onPress: () => void cloudAction(action) },
    ]);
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
        snapshot.packs,
        grant.name,
      );
      update(emptyCheckout());
      setLastScanned("");
      closeScanner();
      setPayment(false);
      setReceiptOrigin("Kassa");
      setReceipt(receiptWithBrand(db, r, grant.name));
      activeReceipt.current = r.id;
      setPrintStatus("");
      setSettingsFromReceipt(false);
      setPage("Chek");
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
    if (!receipt || printLock.current || printerLock.current) return;
    const snapshot = receipt;
    const selected = printer;
    const controller = new AbortController();
    printLock.current = true;
    activePrint.current = controller;
    setBusy(true);
    setPrintStatus(
      kind === "bluetooth"
        ? "Printerga yuborilmoqda…"
        : "Chek PDF tayyorlanmoqda…",
    );
    const updateStatus = (message: string) => {
      if (activeReceipt.current === snapshot.id) setPrintStatus(message);
    };
    try {
      await boundedJob(
        async (signal) => {
          if (kind === "bluetooth") {
            if (!selected) throw Error("Printer tanlanmagan");
            await printBluetooth(selected, snapshot, signal);
          } else if (kind === "print")
            await printReceipt(
              snapshot,
              printerWidth === 576 ? 80 : 58,
              signal,
              air?.url,
            );
          else
            await shareReceipt(
              snapshot,
              printerWidth === 576 ? 80 : 58,
              signal,
            );
        },
        kind === "bluetooth" ? 35000 : 45000,
        controller,
      );
      updateStatus(
        kind === "bluetooth"
          ? "Chek printerga yuborildi. Qog‘oz chiqqanini tekshiring."
          : kind === "print"
            ? ios
              ? "AirPrint so‘rovi yuborildi. Chekni tekshiring."
              : "Android chop etish oynasi ochildi. Printerni tanlab tasdiqlang."
            : "PDF ulashish oynasi yakunlandi.",
      );
    } catch (e) {
      updateStatus(
        (e instanceof Error ? e.message : String(e)) + " Savdo saqlangan.",
      );
    } finally {
      if (activePrint.current === controller) {
        activePrint.current = undefined;
        printLock.current = false;
        setBusy(false);
      }
    }
  }
  function stopWaiting() {
    if (!activePrint.current) return;
    Alert.alert(
      "Kutishni to‘xtatish",
      "Printerga yuborilgan chek chiqishi mumkin. Qog‘ozni tekshirmasdan qayta chop etmang.",
      [
        { text: "Davom etish", style: "cancel" },
        {
          text: "Kutishni to‘xtatish",
          onPress: () => activePrint.current?.abort(),
        },
      ],
    );
  }
  const dates = dailyReports(sales, returns, expenseList, today, stockHistory);
  const report = dates.find((d) => d.date === reportDate) ?? dates[0];
  const inv = inventorySummary(items);
  const movementLabels: Record<StockMovement["kind"], string> = {
    opening: "Boshlang‘ich qoldiq",
    add: "Yangi mahsulot",
    receive: "Kirim",
    sale: "Savdo",
    return: "Qaytarish",
    writeoff: "Hisobdan chiqarish",
    edit: "Tahrirlash",
    archive: "Arxivlash",
    restore: "Tiklash",
  };
  const filteredHistory = stockHistory.filter(
    (m) =>
      m.code.includes(historyFilter) ||
      m.name.toLowerCase().includes(historyFilter.toLowerCase()),
  );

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
    if (!isOwner) return;
    setReceipt(receiptWithBrand(db, r, grant.name));
    activeReceipt.current = r.id;
    setPrintStatus("");
    setReceiptOrigin("Hisobot");
    setPage("Chek");
    setSettingsFromReceipt(false);
  }
  let quote: number | undefined;
  if (returnLine) {
    try {
      quote = returnQuote(
        returnLine.receipt,
        returnLine.product.code,
        returned(returnLine.receipt, returnLine.product),
        parseQty(returnLine.product, returnQty),
      ).amount;
    } catch {}
  }
  const qr = receipt ? receiptQR(receipt) : undefined;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <ScrollView
            key={page}
            keyboardShouldPersistTaps="handled"
            style={{ flex: 1 }}
            contentContainerStyle={s.content}
          >
            <View
              style={[
                s.row,
                { backgroundColor: "#E3F3ED", borderRadius: 10, padding: 10 },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={s.bold}>{grant.name}</Text>
                <Text style={s.caption}>
                  {grant.code} · {isOwner ? "Do‘kon egasi" : "Kassir"}
                </Text>
              </View>
              <Text
                style={{
                  color: offline ? "#A34332" : green,
                  fontWeight: "700",
                }}
              >
                {offline ? "Internetsiz" : "Faol"}
              </Text>
            </View>
            {page === "Do‘kon nazorati" ? (
              <SectionTitle name="store" title="Do‘kon nazorati" />
            ) : page === "Chek printeri" ? (
              <SectionTitle
                name="printer"
                title="Chek printeri"
                onBack={() =>
                  navigate(settingsFromReceipt ? "Chek" : "Sozlamalar")
                }
              />
            ) : (
              <>
                <View
                  style={[
                    s.row,
                    page === "Yaroqlilik muddati" && {
                      backgroundColor: "#064C3A",
                      padding: 12,
                      borderRadius: 10,
                    },
                  ]}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      gap: 7,
                      alignItems: "center",
                      flexShrink: 1,
                    }}
                  >
                    <Image
                      source={require("./assets/birkassa.png")}
                      style={{ width: 30, height: 30, borderRadius: 8 }}
                      accessibilityLabel="BIRKASSA logotipi"
                    />
                    <Text
                      style={[
                        s.brand,
                        page === "Yaroqlilik muddati" && { color: "white" },
                      ]}
                    >
                      BIRKASSA
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Sozlamalar"
                    onPress={() => navigate("Sozlamalar")}
                    accessibilityState={{ selected: page === "Sozlamalar" }}
                    style={({ pressed }) => ({
                      minWidth: 44,
                      minHeight: 44,
                      paddingHorizontal: 10,
                      borderRadius: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      backgroundColor:
                        page === "Yaroqlilik muddati"
                          ? "#24634F"
                          : page === "Sozlamalar"
                            ? "#CDEBDD"
                            : "#E3F3ED",
                      opacity: pressed ? 0.7 : 1,
                    })}
                  >
                    <UIIcon
                      name="settings"
                      color={page === "Yaroqlilik muddati" ? "white" : green}
                      size={22}
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: page === "Yaroqlilik muddati" ? "white" : green,
                      }}
                    >
                      Sozlamalar
                    </Text>
                  </Pressable>
                </View>
                {page === "Yaroqlilik muddati" ? (
                  <SectionTitle
                    name="calendar"
                    title="Yaroqlilik muddati"
                    onBack={() => navigate("Ombor")}
                  />
                ) : (
                  <Text style={s.title}>{page}</Text>
                )}
              </>
            )}
            {page === "Do‘kon nazorati" && (
              <Overview
                dates={dates}
                today={today}
                period={period}
                setPeriod={setPeriod}
                inv={inv}
                expired={expiredCount}
                soon={soonCount}
                onExpiry={() => navigate("Yaroqlilik muddati")}
                onStock={(mode) => {
                  navigate("Ombor");
                  setStockFilter(mode);
                  patch({ query: "" });
                }}
                onReports={() => {
                  setReportDate(today);
                  navigate("Hisobot");
                }}
              />
            )}
            {page === "Yaroqlilik muddati" && (
              <>
                <View style={s.row}>
                  <Tile
                    icon="alert"
                    label="Muddati o‘tgan"
                    value={expiredCount}
                    tone="danger"
                    onPress={() => setExpiryFilter("expired")}
                  />
                  <Tile
                    icon="calendar"
                    label="7 kun qoldi"
                    value={soonCount}
                    tone="warning"
                    onPress={() => setExpiryFilter("soon")}
                  />
                </View>
                <Text style={s.caption}>
                  Partiyalar soni · {today} · Toshkent vaqti
                </Text>
                <TextInput
                  style={s.input}
                  placeholder="Mahsulot nomi yoki shtrix-kod"
                  value={expiryQuery}
                  onChangeText={setExpiryQuery}
                />
                <View
                  style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}
                >
                  {(
                    [
                      ["all", "Barchasi"],
                      ["expired", "O‘tgan"],
                      ["soon", "7 kun"],
                      ["ok", "Yaroqli"],
                      ["unknown", "Sanasiz"],
                    ] as const
                  ).map(([key, label]) => (
                    <Button
                      key={key}
                      small
                      tone={expiryFilter === key ? "green" : "neutral"}
                      title={label}
                      onPress={() => setExpiryFilter(key)}
                    />
                  ))}
                </View>
                {expiryRows.slice(0, expiryLimit).map((b) => (
                  <BatchRow
                    key={b.code + ":" + b.date}
                    batch={b}
                    today={today}
                    onPress={() => openBatch(b)}
                    thumbnail={
                      <ProductThumb
                        code={b.code}
                        revision={photoRevision}
                        read={readPhoto}
                      />
                    }
                  />
                ))}
                {expiryRows.length > expiryLimit && (
                  <Button
                    tone="light"
                    title="Yana ko‘rsatish"
                    onPress={() => setExpiryLimit((n) => n + 40)}
                  />
                )}
                {!expiryRows.length && (
                  <View style={s.list}>
                    <Text style={s.bold}>Partiya topilmadi</Text>
                    <Text style={s.caption}>
                      Mahsulot qo‘shishda yoki kirimda muddatni kiriting. Eski
                      qoldiq uchun Sanasiz filtridan foydalaning.
                    </Text>
                  </View>
                )}
                <Text style={s.caption}>
                  Har bir partiya alohida hisoblanadi. Kassada jismonan eng
                  yaqin muddatli yaroqli mahsulotni tanlang. Muddati o‘tgan
                  partiya bo‘lsa, savdo bloklanadi.
                </Text>
              </>
            )}
            {page === "Kassa" && (
              <>
                <View style={s.hero}>
                  <Text style={{ color: "#b8dacf", fontSize: 14 }}>
                    SAVAT / {lines.length} xil mahsulot
                  </Text>
                  <View style={s.row}>
                    <Text style={[s.heroAmount, { flex: 1 }]}>
                      {money(total)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Chek printerini ulash"
                      style={{
                        padding: 10,
                        backgroundColor: "#23574A",
                        borderRadius: 12,
                        alignItems: "center",
                      }}
                      onPress={() => navigate("Chek printeri")}
                    >
                      <UIIcon name="printer" size={23} color="white" />
                      <Text style={{ fontSize: 12, color: "white" }}>
                        Printer
                      </Text>
                    </Pressable>
                  </View>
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
                              "itf14",
                              "qr",
                              "datamatrix",
                            ],
                          }}
                          onBarcodeScanned={({ data, type }) =>
                            scanned(scanCode(data, type), type)
                          }
                          onMountError={() => {
                            closeScanner();
                            Alert.alert(
                              "Kamera ochilmadi",
                              "Qayta urinib ko‘ring.",
                            );
                          }}
                        />
                        <View pointerEvents="none" style={s.scanFrame} />
                      </View>
                      <Text
                        accessibilityLiveRegion="polite"
                        style={{
                          color: "white",
                          fontWeight: "700",
                          fontSize: 14,
                        }}
                      >
                        {scanStatus}
                      </Text>
                      <View style={s.row}>
                        <Text
                          style={{ color: "#D3E7DF", fontSize: 12, flex: 1 }}
                        >
                          Keyingi kodni qarating. Bir xil kodda mahsulotni
                          kameradan uzoqlashtirib, 2 soniyadan keyin qayta
                          qarating yoki savatdagi + ni bosing.
                        </Text>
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
                      title="▥  Shtrix-kod / QR / Data Matrix"
                      onPress={startScan}
                    />
                  )}
                </View>
                {lastScanned &&
                  items.some((p) => p.code === lastScanned) &&
                  (() => {
                    const p = items.find((p) => p.code === lastScanned)!;
                    return (
                      <View
                        style={[u.panel, u.row, { borderColor: "#B6DCC7" }]}
                      >
                        {thumb(p, 92)}
                        <View style={{ flex: 1, gap: 5 }}>
                          <Text
                            style={{
                              fontSize: 11,
                              fontWeight: "800",
                              color: green,
                            }}
                          >
                            SKANERLANDI
                          </Text>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text
                            style={{
                              fontSize: 18,
                              fontWeight: "800",
                              color: ink,
                            }}
                          >
                            {money(p.price)} / {p.unit || "dona"}
                            {p.packSize
                              ? " · " + money(p.packPrice!) + "/" + p.packKind
                              : ""}
                          </Text>
                          <Text style={s.caption}>
                            Savatda {quantityText(p, state.basket[p.code] ?? 0)}
                          </Text>
                          {!!photoMessages[p.code] && !readPhoto(p.code) && (
                            <Text style={s.caption}>
                              {photoMessages[p.code]}
                            </Text>
                          )}
                        </View>
                      </View>
                    );
                  })()}
                <View style={s.row}>
                  <TextInput
                    style={[s.input, { flex: 1 }]}
                    value={state.query}
                    onChangeText={(query) => patch({ query })}
                    placeholder="Nom, kod, kategoriya"
                    placeholderTextColor={muted}
                  />
                  {isOwner && (
                    <Button
                      tone="light"
                      title="+ Yangi mahsulot"
                      onPress={() =>
                        addForm(/^\d+$/.test(state.query) ? state.query : "")
                      }
                    />
                  )}
                </View>
                {isOwner &&
                  !state.query &&
                  !lines.length &&
                  (inv.empty.length > 0 || inv.low.length > 0) && (
                    <Pressable
                      style={[
                        s.row,
                        {
                          backgroundColor: "#FFF3DE",
                          padding: 12,
                          borderRadius: 12,
                        },
                      ]}
                      onPress={() => {
                        navigate("Ombor");
                        setStockFilter(inv.empty.length ? "empty" : "low");
                      }}
                    >
                      <Text style={{ color: "#87481D", fontWeight: "700" }}>
                        Tugagan: {inv.empty.length} · Kam qolgan:{" "}
                        {inv.low.length}
                      </Text>
                      <Text style={s.bold}>Ombor ›</Text>
                    </Pressable>
                  )}
                {state.query !== "" && (
                  <View style={s.list}>
                    {filtered.length ? (
                      filtered.slice(0, searchLimit).map((p) => (
                        <View key={p.code} style={s.listRow}>
                          {thumb(p)}
                          <View style={{ flex: 1 }}>
                            <Text style={s.bold}>{p.name}</Text>
                            <Text style={s.caption}>
                              {money(p.price)} / {p.unit || "dona"} ·{" "}
                              {p.stock ? (
                                quantityText(p, p.stock)
                              ) : (
                                <Text style={{ color: "#a34332" }}>
                                  Qolmagan
                                </Text>
                              )}
                            </Text>
                          </View>
                          <Button
                            small
                            title="+ Savat"
                            disabled={p.stock <= (state.basket[p.code] ?? 0)}
                            onPress={() => {
                              chooseSale(p);
                              patch({ query: "" });
                            }}
                          />
                        </View>
                      ))
                    ) : (
                      <Text style={s.caption}>Mahsulot topilmadi.</Text>
                    )}
                    {filtered.length > searchLimit && (
                      <Button
                        tone="light"
                        title="Yana ko‘rsatish"
                        onPress={() => setSearchLimit((n) => n + 30)}
                      />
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
                        {thumb(p, 52)}
                        <View style={{ flex: 1, gap: 3 }}>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text style={s.caption}>
                            {detail(
                              p,
                              state.basket[p.code],
                              state.packs?.[p.code] || 0,
                            )}
                          </Text>
                          <Text style={s.amount}>
                            {money(
                              gross(
                                p,
                                state.basket[p.code],
                                state.packs?.[p.code] || 0,
                              ),
                            )}
                          </Text>
                        </View>
                        <View style={{ gap: 6, alignItems: "flex-end" }}>
                          <View style={s.row}>
                            <Button
                              small
                              tone="neutral"
                              title="−"
                              onPress={() => chooseSale(p, true)}
                            />
                            <Text style={s.bold}>
                              {decimal(p, state.basket[p.code])}
                            </Text>
                            <Button
                              small
                              tone="light"
                              title="+"
                              disabled={p.stock <= state.basket[p.code]}
                              onPress={() => chooseSale(p)}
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
                    <Text style={s.bold}>
                      {sales.length
                        ? "Tez tanlash · ko‘p sotiladiganlar"
                        : "Tez tanlash"}
                    </Text>
                    {best.length === 0 && (
                      <Text style={s.caption}>
                        Omborda sotiladigan mahsulot qolmagan.
                      </Text>
                    )}
                    {best.map((p) => (
                      <View key={p.code} style={s.listRow}>
                        {thumb(p)}
                        <View style={{ flex: 1 }}>
                          <Text style={s.bold}>{p.name}</Text>
                          <Text style={s.caption}>
                            {money(p.price)} / {p.unit || "dona"} ·{" "}
                            {p.stock ? (
                              quantityText(p, p.stock)
                            ) : (
                              <Text style={{ color: "#a34332" }}>Qolmagan</Text>
                            )}
                          </Text>
                        </View>
                        <Button
                          small
                          title="+ Savat"
                          disabled={!p.stock}
                          onPress={() => chooseSale(p)}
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
                  <Text style={s.heroAmount}>{stockText(items)}</Text>
                  <Text style={{ color: "white" }}>
                    {inv.count} xil · Tugagan: {inv.empty.length} · Kam qolgan:{" "}
                    {inv.low.length}
                  </Text>
                  <Text style={{ color: "white" }}>
                    Qoldiq tannarxi: {inv.incomplete ? "Tannarx noma’lum" : money(inv.cost)}
                  </Text>
                  <Text style={{ color: "white" }}>
                    Sotish qiymati: {money(inv.retail)}
                  </Text>
                  <Text style={{ color: "white" }}>
                    Qoldiqning taxminiy yalpi foydasi:{" "}
                    {inv.incomplete ? "Tannarx noma’lum" : money(inv.retail - inv.cost)}
                  </Text>
                </View>
                <Button title="+ Tezkor kirim · AI / Excel / skaner" onPress={() => { closeScanner(); closeExpiryScanner(); setQuickIntake(true); }} />
                <Button title="+ Yangi mahsulot" tone="light" onPress={() => addForm()} />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigate("Yaroqlilik muddati")}
                  style={[u.panel, u.row]}
                >
                  <UIIcon name="calendar" />
                  <View style={{ flex: 1 }}>
                    <Text style={s.bold}>Yaroqlilik muddati</Text>
                    <Text style={s.caption}>
                      {expiredCount} muddati o‘tgan · {soonCount} yaqin partiya
                    </Text>
                  </View>
                  <UIIcon name="chevron" size={20} />
                </Pressable>
                {stockFilter !== "all" && (
                  <Button
                    tone="light"
                    title={
                      (stockFilter === "low" ? "Kam qolgan" : "Tugagan") +
                      " · Barchasini ko‘rish"
                    }
                    onPress={() => setStockFilter("all")}
                  />
                )}
                <Button
                  tone="light"
                  title="Ombor harakatlari tarixi"
                  onPress={() => openHistory()}
                />
                <Button
                  tone="neutral"
                  title="Omborni CSV faylga chiqarish"
                  disabled={exportBusy}
                  onPress={() =>
                    runExport(() =>
                      shareCsv("BIRKASSA-ombor.csv", stockCsv(items, archived)),
                    )
                  }
                />
                <TextInput
                  style={s.input}
                  placeholder="Nom, kod, kategoriya"
                  value={state.query}
                  onChangeText={(query) => patch({ query })}
                />
                <View style={s.list}>
                  {filtered
                    .filter(
                      (p) =>
                        stockFilter === "all" ||
                        (stockFilter === "low" ? low(p) : p.stock === 0),
                    )
                    .slice(0, stockLimit)
                    .map((p) => (
                      <View
                        key={p.code}
                        style={[
                          s.listRow,
                          {
                            flexDirection: "column",
                            alignItems: "stretch",
                            gap: 10,
                          },
                        ]}
                      >
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          {thumb(p, 76)}
                          <View style={{ flex: 1, gap: 4 }}>
                            <Text style={s.bold}>{p.name}</Text>
                            <Text style={s.caption}>
                              {p.category ? p.category + " · " : ""}
                              {p.internal ? "Kodsiz" : p.code} ·{" "}
                              {quantityText(p, p.stock)}
                            </Text>
                            <Text style={s.amount}>
                              Sotish: {money(p.price)} · Kelish: {p.costPending ? "Noma’lum" : money(p.cost)}{" "}
                              / {p.unit || "dona"}
                              {p.packSize
                                ? " · " +
                                  p.packKind +
                                  " (" +
                                  p.packSize +
                                  ") " +
                                  money(p.packPrice!)
                                : ""}
                            </Text>
                            <Text
                              style={{
                                color:
                                  p.stock === 0
                                    ? "#a34332"
                                    : low(p)
                                      ? "#a06a16"
                                      : green,
                                fontSize: 12,
                                fontWeight: "700",
                              }}
                            >
                              {p.stock === 0
                                ? "Tugagan"
                                : low(p)
                                  ? "Kam qolgan"
                                  : "Mavjud"}
                            </Text>
                          </View>
                        </View>
                        <View
                          style={{
                            gap: 6,
                            flexDirection: "row",
                            flexWrap: "wrap",
                          }}
                        >
                          <Button
                            small
                            tone="light"
                            title="QR yorliq"
                            disabled={printerBusy || busy}
                            onPress={() => label(p)}
                          />
                          <Button
                            small
                            tone="light"
                            title="Muddatlar"
                            onPress={() => {
                              setExpiryFilter("all");
                              setExpiryQuery(p.code);
                              navigate("Yaroqlilik muddati");
                            }}
                          />
                          <Button
                            small
                            tone="light"
                            title="+ Kirim"
                            onPress={() => {
                              incomingLock.current = false;
                              incomingId.current = newId();
                              setInPack(false);
                              setIncomingQty("");
                              setIncomingDate("");
                              setIncoming(p);
                            }}
                          />
                          <Button
                            small
                            tone="neutral"
                            title="Tahrirlash"
                            onPress={() => openEdit(p)}
                          />
                          <Button
                            small
                            tone="light"
                            title="Rasm"
                            onPress={() => openPhoto(p)}
                          />
                          <Button
                            small
                            tone="danger"
                            title="Olib tashlash"
                            onPress={() => openRemove(p)}
                          />
                          <Button
                            small
                            tone="light"
                            title="Tarix"
                            onPress={() => openHistory(p.code)}
                          />
                          {p.stock > 0 && (
                            <Button
                              small
                              title="+ Savat"
                              disabled={p.stock <= (state.basket[p.code] ?? 0)}
                              onPress={() => {
                                chooseSale(p);
                                navigate("Kassa");
                                patch({ query: "" });
                              }}
                            />
                          )}
                        </View>
                      </View>
                    ))}
                  {filtered.filter(
                    (p) =>
                      stockFilter === "all" ||
                      (stockFilter === "low" ? low(p) : p.stock === 0),
                  ).length > stockLimit && (
                    <Button
                      tone="light"
                      title="Yana ko‘rsatish"
                      onPress={() => setStockLimit((n) => n + 40)}
                    />
                  )}
                  {!filtered.some(
                    (p) =>
                      stockFilter === "all" ||
                      (stockFilter === "low" ? low(p) : p.stock === 0),
                  ) && <Text style={s.caption}>Mahsulotlar yo‘q.</Text>}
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
            {page === "Ombor tarixi" && (
              <>
                <Button
                  tone="light"
                  title="‹ Omborga qaytish"
                  onPress={() => navigate("Ombor")}
                />
                <TextInput
                  style={s.input}
                  placeholder="Mahsulot nomi yoki kodi"
                  value={historyFilter}
                  onChangeText={(v) => {
                    setHistoryFilter(v);
                    setHistoryLimit(50);
                  }}
                />
                <Button
                  tone="neutral"
                  title="Harakatlarni CSV faylga chiqarish"
                  disabled={exportBusy}
                  onPress={() =>
                    runExport(() =>
                      shareCsv(
                        "BIRKASSA-harakatlar.csv",
                        movementsCsv(filteredHistory),
                      ),
                    )
                  }
                />
                <Text style={s.caption}>
                  {filteredHistory.length} ta yozuv. Eski versiyadagi qoldiq
                  boshlang‘ich yozuv sifatida kiritilgan.
                </Text>
                {filteredHistory.slice(0, historyLimit).map((m) => (
                  <View key={m.id} style={s.list}>
                    <View style={s.row}>
                      <Text style={[s.bold, { flex: 1 }]}>{m.name}</Text>
                      <Text
                        style={{
                          fontWeight: "800",
                          color: m.quantity < 0 ? "#a34332" : green,
                        }}
                      >
                        {m.quantity > 0 ? "+" : ""}
                        {quantityText(m, m.quantity)}
                      </Text>
                    </View>
                    <Text style={s.caption}>
                      {movementLabels[m.kind]} · {m.code} ·{" "}
                      {decimal(m, m.before_stock)} →{" "}
                      {quantityText(m, m.after_stock)}
                    </Text>
                    <Text style={s.caption}>{m.reason}</Text>
                    <Text style={s.caption}>
                      {new Date(m.time).toLocaleString("uz-UZ", {
                        timeZone: "Asia/Tashkent",
                      })}
                    </Text>
                  </View>
                ))}
                {filteredHistory.length > historyLimit && (
                  <Button
                    tone="light"
                    title="Yana ko‘rsatish"
                    onPress={() => setHistoryLimit((n) => n + 50)}
                  />
                )}
                {!filteredHistory.length && (
                  <Text style={s.caption}>Harakatlar topilmadi.</Text>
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
                  <Text style={s.heroAmount}>{report.incomplete ? "Tannarx noma’lum" : money(report.net)}</Text>
                  <Text style={{ color: "white" }}>
                    Yalpi foyda {report.incomplete ? "Noma’lum" : money(report.gross)}
                  </Text>
                  <Text style={{ color: "#b8dacf", fontSize: 12 }}>
                    Kiritilgan xarajatlar va hisobdan chiqarilgan qoldiqdan
                    keyin. Soliq va yozilmagan xarajatlar hisobga olinmagan.
                  </Text>
                </View>
                <View style={s.list}>
                  {[
                    ["Tushum (qaytarishlar chegirilgan)", report.revenue],
                    ["Sotilgan mahsulot tannarxi", report.cost],
                    ["Yalpi foyda", report.gross],
                    ["Kiritilgan xarajatlar", report.expense],
                    ["Hisobdan chiqarilgan qoldiq tannarxi", report.loss],
                    ["Hisoblangan foyda", report.net],
                  ].map(([label, value]) => (
                    <View key={label} style={s.row}>
                      <Text style={[s.caption, { flex: 1 }]}>{label}</Text>
                      <Text style={s.bold}>{report.incomplete && label!=="Tushum (qaytarishlar chegirilgan)" && label!=="Kiritilgan xarajatlar" ? "Noma’lum" : money(Number(value))}</Text>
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
                    {stockText(items)} · {inv.count} xil mahsulot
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
                      {p.name} — {quantityText(p, p.stock)}
                    </Text>
                  ))}
                  <Button
                    tone="light"
                    title="Omborga o‘tish"
                    onPress={() => navigate("Ombor")}
                  />
                </View>
                <Button
                  tone="light"
                  title="Kunlik hisobotlarni CSV faylga chiqarish"
                  disabled={exportBusy}
                  onPress={() =>
                    runExport(() =>
                      shareCsv(
                        "BIRKASSA-kunlik-hisobot.csv",
                        reportsCsv(dates),
                      ),
                    )
                  }
                />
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
                          Yalpi foyda: {r.lines.some(p=>p.costPending) ? "Tannarx noma’lum" : money(r.profit)}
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
                      {r.code} ·{" "}
                      {quantityText(
                        [...items, ...archived].find(
                          (p) => p.code === r.code,
                        ) || {},
                        r.quantity,
                      )}{" "}
                      · Chek {r.sale_id}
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
            {page === "Chek" && receipt && (
              <>
                <ReceiptBrandHeader receipt={receipt} />
                <Text style={[s.bold, { color: green }]}>
                  ✓ Savdo saqlangan
                </Text>
                <Text style={s.caption}>FISKAL CHEK EMAS · № {receipt.id}</Text>
                <Text style={s.caption}>
                  {new Date(receipt.time).toLocaleString("uz-UZ", {
                    timeZone: "Asia/Tashkent",
                  })}
                </Text>
                {receipt.lines.map((p) => (
                  <View key={p.code} style={s.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.bold}>{p.name}</Text>
                      <Text style={s.caption}>{detail(p)}</Text>
                      {returned(receipt, p) > 0 && (
                        <Text style={s.caption}>
                          Qaytarildi: {quantityText(p, returned(receipt, p))}
                        </Text>
                      )}
                    </View>
                    <Text style={s.bold}>{money(gross(p))}</Text>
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
                <View style={s.list}>
                  <Text style={s.bold}>
                    {directPrinterAvailable
                      ? printer
                        ? "Printer · " + printer.name
                        : "Printer tanlanmagan"
                      : ios
                        ? air?.name || "AirPrint"
                        : "Android orqali chop etish"}
                  </Text>
                  <Text style={s.caption}>
                    {directPrinterAvailable && printer
                      ? "Tanlangan printerga bevosita yuboriladi."
                      : directPrinterAvailable
                        ? "Sozlamalarda juftlangan printerni tanlang."
                        : ios
                          ? "AirPrint yoki PDF orqali chiqarish."
                          : "Expo Go oddiy Bluetooth ESC/POS printeriga bevosita ulanmaydi. Android tanigan printer yoki PDF dan foydalaning."}
                  </Text>
                  {directPrinterAvailable && (
                    <Button
                      tone="light"
                      title="Android orqali chop etish"
                      disabled={busy || printerBusy}
                      onPress={() => output("print")}
                    />
                  )}
                  <Button
                    tone="light"
                    title="PDF saqlash / ulashish"
                    disabled={busy || printerBusy}
                    onPress={() => output("share")}
                  />
                  <Button
                    tone="neutral"
                    title="Printer sozlamalari"
                    onPress={() => navigate("Chek printeri")}
                  />
                </View>
                {receiptOrigin === "Hisobot" && (
                  <Button
                    tone="neutral"
                    title="Hisobotga qaytish"
                    onPress={() => navigate("Hisobot")}
                  />
                )}
                {receiptOrigin === "Hisobot" &&
                  receipt.lines
                    .filter((p) => returned(receipt, p) < p.stock)
                    .map((p) => (
                      <Button
                        key={p.code}
                        tone="danger"
                        title={"Qaytarish · " + p.name}
                        onPress={() => {
                          navigate("Hisobot");
                          returnLock.current = false;
                          setReturnQty(
                            decimal(
                              p,
                              Math.min(
                                scale(p),
                                p.stock - returned(receipt, p),
                              ),
                            ),
                          );
                          setRefundDate("");
                          setReturnLine({ receipt, product: p });
                        }}
                      />
                    ))}
              </>
            )}
            {page === "Chek printeri" && (
              <>
                <View
                  style={[
                    u.hero,
                    { flexDirection: "row", alignItems: "center", gap: 14 },
                  ]}
                >
                  <UIIcon name="printer" size={46} color="white" />
                  <View style={{ flex: 1, gap: 5 }}>
                    <Text
                      style={{
                        fontSize: 22,
                        fontWeight: "900",
                        color: "white",
                      }}
                    >
                      {printerBusy
                        ? "Tekshirilmoqda…"
                        : directPrinterAvailable
                          ? printerVerified
                            ? "Tekshiruv o‘tdi"
                            : printer
                              ? "Printer tanlangan"
                              : "Printer tanlanmagan"
                          : ios
                            ? "AirPrint"
                            : "Android chop etish"}
                    </Text>
                    <Text style={{ color: "#C9EBDD", fontSize: 13 }}>
                      {directPrinterAvailable
                        ? printerVerified
                          ? "Oxirgi ulanish tekshiruvi muvaffaqiyatli."
                          : printer
                            ? "Sinov chekini chiqarib tekshiring."
                            : "Bluetooth printerni juftlang."
                        : ios
                          ? "iPhone · Wi-Fi / PDF"
                          : "Expo Go · Android printer/PDF"}
                    </Text>
                  </View>
                </View>
                <View style={u.panel}>
                  <View style={u.row}>
                    <View style={u.productIcon}>
                      <UIIcon name="printer" size={32} />
                    </View>
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={s.bold}>
                        {directPrinterAvailable
                          ? (printer?.name ?? "Bluetooth printer")
                          : ios
                            ? air?.name || "AirPrint printeri"
                            : "Android chop etish xizmati"}
                      </Text>
                      <Text style={s.caption}>
                        {directPrinterAvailable
                          ? (printer?.address ?? "Qurilma tanlanmagan")
                          : ios
                            ? "Telefon va AirPrint printerini bir Wi-Fi tarmog‘iga ulang."
                            : "Tizimdan printer tanlang yoki PDF saqlang"}
                      </Text>
                      {directPrinterAvailable && printer && (
                        <View style={u.row}>
                          <UIIcon name="bluetooth" size={15} />
                          <Text style={s.caption}>
                            {printerVerified
                              ? "Oxirgi tekshiruv o‘tdi"
                              : "Sinov kerak"}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                  {ios && (
                    <>
                      <Button
                        title={
                          air
                            ? "AirPrint printerini almashtirish"
                            : "AirPrint printerini tanlash"
                        }
                        disabled={printerBusy || busy}
                        onPress={() =>
                          runPrinter(async (signal) => {
                            const found = await Print.selectPrinterAsync();
                            ensureJobActive(signal);
                            if (found?.url) selectAir(found);
                          })
                        }
                      />
                      {!!air && (
                        <Button
                          title="Tanlovni bekor qilish"
                          tone="neutral"
                          onPress={() => attempt(() => selectAir())}
                        />
                      )}
                    </>
                  )}
                  {directPrinterAvailable && (
                    <>
                      <Button
                        title="1. Bluetooth orqali printerni juftlash"
                        tone="green"
                        disabled={printerBusy || busy}
                        onPress={() => {
                          waitingPair.current = true;
                          void runPrinter(async () => {
                            try {
                              await openBluetoothSettings();
                            } catch (e) {
                              waitingPair.current = false;
                              throw e;
                            }
                          });
                        }}
                      />
                      <Button
                        title="2. Juftlangan qurilmalarni ko‘rish"
                        tone="light"
                        disabled={printerBusy || busy}
                        onPress={refreshPrinterList}
                      />
                      <Text style={s.caption}>
                        Printerni yoqing, Android Bluetooth sozlamasidan
                        juftlang. PIN so‘ralsa, printer yo‘riqnomasidagi kodni
                        kiriting. Keyin shu sahifaga qayting.
                      </Text>
                      {printerListOpened && !printerBusy && !devices.length && (
                        <Text style={s.caption}>
                          Juftlangan qurilma ro‘yxati bo‘sh.
                        </Text>
                      )}
                      {devices.map((d) => (
                        <View key={d.address} style={s.listRow}>
                          <View style={{ flex: 1 }}>
                            <Text style={s.bold}>{d.name}</Text>
                            <Text style={s.caption}>{d.address}</Text>
                          </View>
                          <Button
                            small
                            tone={
                              printer?.address === d.address ? "green" : "light"
                            }
                            title={
                              printer?.address === d.address
                                ? "Qayta ulash"
                                : "Ulanish"
                            }
                            disabled={printerBusy || busy}
                            onPress={() => connectSelected(d)}
                          />
                        </View>
                      ))}
                    </>
                  )}
                </View>
                <View style={u.row}>
                  <Text style={[s.bold, { flex: 1 }]}>
                    {directPrinterAvailable
                      ? "3. Chek kengligi"
                      : "Chek kengligi"}
                  </Text>
                  {([384, 576] as const).map((width) => (
                    <View key={width} style={{ flex: 1 }}>
                      <Button
                        disabled={busy || printerBusy}
                        tone={printerWidth === width ? "green" : "neutral"}
                        title={width === 384 ? "58 mm" : "80 mm"}
                        onPress={() => {
                          setPrinterWidth(width);
                          if (printer) savePrinter({ ...printer, width });
                          else
                            attempt(() =>
                              setSetting(db, "printerWidth", String(width)),
                            );
                        }}
                      />
                    </View>
                  ))}
                </View>
                <Button
                  title={
                    printerBusy
                      ? "Tayyorlanmoqda…"
                      : directPrinterAvailable
                        ? "4. Sinov chekini chiqarish"
                        : "▤  Sinov chekini chiqarish"
                  }
                  disabled={
                    busy || printerBusy || (directPrinterAvailable && !printer)
                  }
                  onPress={() =>
                    runPrinter(async (signal) => {
                      if (directPrinterAvailable && printer) {
                        await printBluetooth(
                          printer,
                          { ...brandedSample, time: Date.now() },
                          signal,
                        );
                        ensureJobActive(signal);
                        setPrinterVerified(true);
                        setPrinterStatus(
                          "Sinov cheki yuborildi. Qog‘oz chiqqanini tekshiring.",
                        );
                      } else {
                        await printReceipt(
                          { ...brandedSample, time: Date.now() },
                          printerWidth === 576 ? 80 : 58,
                          signal,
                          air?.url,
                        );
                        ensureJobActive(signal);
                        setPrinterStatus(
                          ios
                            ? "AirPrint orqali sinov yuborildi. Qog‘ozni tekshiring."
                            : "Android chop etish oynasidan printer yoki PDF ni tanlang.",
                        );
                      }
                    })
                  }
                />
                {!!printerStatus && (
                  <View style={u.panel}>
                    <Text style={s.bold}>{printerStatus}</Text>
                  </View>
                )}
                {printerBusy && (
                  <Text style={s.caption}>
                    35 soniyagacha kuting. Kassaga qaytish mumkin.
                  </Text>
                )}
                <ReceiptPreview width={printerWidth} sample={brandedSample} />
                {directPrinterAvailable && printer && (
                  <View style={u.panel}>
                    <Button
                      tone="light"
                      title="Ulanishni tekshirish"
                      disabled={busy || printerBusy}
                      onPress={() =>
                        runPrinter(async (signal) => {
                          await checkPrinter(printer, signal);
                          ensureJobActive(signal);
                          setPrinterVerified(true);
                          setPrinterStatus(
                            "Bluetooth SPP ulanishi tekshirildi. Sinov chekini chiqarib ko‘ring.",
                          );
                        })
                      }
                    />
                    <Button
                      tone="neutral"
                      title="Printer tanlovini olib tashlash"
                      disabled={busy || printerBusy}
                      onPress={() => savePrinter(undefined)}
                    />
                    <Text style={s.caption}>
                      Sinov muvaffaqiyatli bo‘lsa, savdo chekidagi Chop etish
                      tugmasi shu printerga yuboradi. Ulanish doimiy emas.
                    </Text>
                  </View>
                )}
                {ios && (
                  <Text style={s.caption}>
                    AirPrint mosligi zarur. Faqat Bluetooth bilan ishlaydigan
                    ESC/POS uchun PDF ulashish yoki ishlab chiqaruvchi
                    ilovasidan foydalaning.
                  </Text>
                )}
                {!ios && !directPrinterAvailable && (
                  <Text style={s.caption}>
                    Expo Go oddiy Bluetooth ESC/POS printeriga bevosita ulana
                    olmaydi. BIRKASSA APK ni o‘rnating, so‘ng Bluetooth juftlash
                    va Ulanish tugmasidan foydalaning. Hozir Android tanigan
                    printer yoki PDF orqali chop etishingiz mumkin.
                  </Text>
                )}
                {settingsFromReceipt && (
                  <Button
                    title="Saqlangan chekka qaytish"
                    onPress={() => navigate("Chek")}
                  />
                )}
                <Button
                  tone="light"
                  title="‹ Kassaga qaytish"
                  onPress={() => navigate("Kassa")}
                />
              </>
            )}
            {page === "Xodimlar" && isOwner && <OwnerTeam storeId={grant.id} />}
            {page === "Sozlamalar" && (
              <>
                <LanguageSelector />
                {isOwner && (
                  <ReceiptBrandEditor
                    key={brandRevision}
                    db={db}
                    fallback={grant.name}
                    disabled={cloudBusy}
                    onSaved={() => setBrandRevision((n) => n + 1)}
                  />
                )}
                <View style={s.list}>
                  <Text style={s.bold}>Hisob va do‘kon</Text>
                  <Text style={s.caption}>{email}</Text>
                  <Text style={s.caption}>
                    Obuna:{" "}
                    {new Date(grant.valid_until).toLocaleDateString("uz-UZ")}
                  </Text>
                  {offline && (
                    <Text style={s.caption}>
                      Vaqtinchalik internetsiz rejim. Internetni qayta ulang.
                    </Text>
                  )}
                  {isOwner && (
                    <Button
                      title="Xodimlar · kassirlar"
                      onPress={() => navigate("Xodimlar")}
                    />
                  )}
                  <Button
                    title="Do‘konni almashtirish"
                    tone="light"
                    onPress={() => accountExit(onSwitch)}
                  />
                  <Button
                    title="Hisobdan chiqish"
                    tone="danger"
                    onPress={() => accountExit(onLogout)}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={[u.panel, u.row]}
                  onPress={() => navigate("Chek printeri")}
                >
                  <UIIcon name="printer" size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={s.bold}>Chek printeri</Text>
                    <Text style={s.caption}>
                      {air?.name ??
                        printer?.name ??
                        (ios
                          ? "AirPrint ulash va sinov cheki"
                          : "Printer sozlash va sinov cheki")}
                    </Text>
                  </View>
                  <UIIcon name="chevron" />
                </Pressable>
                {isOwner && (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      style={[u.panel, u.row]}
                      onPress={() => navigate("Yaroqlilik muddati")}
                    >
                      <UIIcon name="calendar" />
                      <Text style={{ ...s.bold, flex: 1 }}>
                        Yaroqlilik muddati
                      </Text>
                      <UIIcon name="chevron" />
                    </Pressable>
                    <View style={s.list}>
                      <View style={s.row}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.bold}>
                            Rasmlarni internetdan qidirish
                          </Text>
                          <Text style={s.caption}>
                            Shtrix-kod skanerlanganda ochiq Open Food Facts
                            katalogidan qidirish.
                          </Text>
                        </View>
                        <Switch
                          accessibilityLabel="Rasmlarni avtomatik qidirish"
                          value={catalogAuto}
                          onValueChange={(enabled) =>
                            attempt(() => {
                              setSetting(
                                db,
                                "catalogAuto",
                                enabled ? "on" : "off",
                              );
                              catalogAutoRef.current = enabled;
                              setCatalogAuto(enabled);
                            })
                          }
                        />
                      </View>
                      <Text style={s.caption}>
                        Faqat haqiqiy xalqaro shtrix-kod yuboriladi. Do‘kon
                        narxi, savdolar, shaxsiy rasmlar yuborilmaydi. OFF
                        tasvirlari CC BY-SA 3.0; katalog to‘liq emas. O‘z
                        rasmlaringiz mahalliy SQLite bazasida saqlanadi.
                      </Text>
                      <Button
                        tone="light"
                        title="Open Food Facts · tasvirlar manbasi"
                        onPress={() =>
                          Linking.openURL(
                            "https://world.openfoodfacts.org/",
                          ).catch(() => Alert.alert("Havola ochilmadi"))
                        }
                      />
                    </View>
                    <View style={s.list}>
                      <Text style={s.bold}>Ma’lumotlar</Text>
                      <Button
                        title={
                          exportBusy
                            ? "Tayyorlanmoqda…"
                            : "SQLite zaxira nusxasini saqlash"
                        }
                        disabled={exportBusy}
                        onPress={() => runExport(() => shareBackup(db))}
                      />
                      <Text style={s.caption}>
                        Zaxira faylini o‘zingiz ishonadigan joyga saqlang.
                      </Text>
                      <Text style={s.caption}>
                        Kunlik savdolar, qaytarishlar va ombor ushbu telefondagi
                        SQLite bazasida saqlanadi. Ilovani o‘chirish yoki
                        ma’lumotlarini tozalash ularni yo‘qotishi mumkin.
                      </Text>
                    </View>
                    <View style={s.list}>
                      <Text style={s.bold}>Bulut zaxirasi</Text>
                      <Text style={s.caption}>
                        Faqat shu do‘kon egasi. Internet kerak. Oxirgi nusxa, 6
                        MB gacha; jonli sinxronizatsiya emas.
                      </Text>
                      <Button
                        title="Bulutga zaxiralash"
                        disabled={cloudBusy || offline}
                        onPress={() => confirmCloud("upload")}
                      />
                      <Button
                        title="Bulutdan tiklash"
                        tone="light"
                        disabled={cloudBusy || offline}
                        onPress={() => confirmCloud("restore")}
                      />
                      <Button
                        title="Eski 0.8 bazasini ko‘chirish"
                        tone="light"
                        disabled={cloudBusy}
                        onPress={() => confirmCloud("legacy")}
                      />
                    </View>
                  </>
                )}
              </>
            )}
          </ScrollView>
          {page === "Chek" && receipt && (
            <View style={s.dock}>
              {
                <Text style={s.caption}>
                  {busy
                    ? printStatus || "Avvalgi chop etish amali davom etmoqda…"
                    : printStatus ||
                      "Savdo saqlangan. Chekni chiqarish yoki yangi savdoni boshlash mumkin."}
                </Text>
              }
              <Button
                title={
                  busy
                    ? "Chop etish amali davom etmoqda…"
                    : directPrinterAvailable && !printer
                      ? "Printer tanlash"
                      : "Chekni chop etish"
                }
                disabled={busy || printerBusy}
                onPress={() => {
                  if (directPrinterAvailable && !printer) {
                    navigate("Chek printeri");
                    return;
                  }
                  void output(
                    directPrinterAvailable && printer ? "bluetooth" : "print",
                  );
                }}
              />
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Button
                    tone="light"
                    title="Yangi savdo"
                    onPress={() => navigate("Kassa")}
                  />
                </View>
                {busy && (
                  <View style={{ flex: 1 }}>
                    <Button
                      tone="neutral"
                      title="Kutishni to‘xtatish"
                      onPress={stopWaiting}
                    />
                  </View>
                )}
              </View>
            </View>
          )}
          {page === "Kassa" && (
            <View style={s.dock}>
              <View style={s.row}>
                <View>
                  <Text style={s.caption}>Jami</Text>
                  <Text style={s.bold}>{money(subtotal)}</Text>
                </View>
                {isOwner && (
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
                )}
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={s.caption}>To‘lovga</Text>
                  <Text style={s.bold}>{money(total)}</Text>
                </View>
              </View>
              <View style={s.row}>
                {isOwner && (
                  <Pressable onPress={() => navigate("Hisobot")}>
                    <Text style={s.caption}>↶ Mahsulotni qaytarish</Text>
                  </Pressable>
                )}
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
          {page === "Yaroqlilik muddati" && (
            <View style={s.dock}>
              <Pressable
                accessibilityRole="button"
                onPress={startExpiryScan}
                style={u.primary}
              >
                <UIIcon name="scan" color="white" />
                <Text style={u.primaryText}>Mahsulotni tekshirish</Text>
              </Pressable>
            </View>
          )}
          <View style={s.nav}>
            {(
              [
                ["Do‘kon nazorati", "Nazorat", "store"],
                ["Kassa", "Kassa", "cart"],
                ["Ombor", "Ombor", "box"],
                ["Hisobot", "Hisobot", "chart"],
                ["Sozlamalar", "Sozlama", "settings"],
              ] as const
            )
              .filter(([t]) => isOwner || t === "Kassa" || t === "Sozlamalar")
              .map(([t, label, icon]) => {
                const selected =
                  page === t ||
                  (t === "Ombor" &&
                    ["Yaroqlilik muddati", "Ombor tarixi"].includes(page)) ||
                  (t === "Sozlamalar" &&
                    ["Chek printeri", "Xodimlar"].includes(page)) ||
                  (t === "Kassa" && page === "Chek");
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    key={t}
                    onPress={() => navigate(t)}
                    style={{
                      flex: 1,
                      alignItems: "center",
                      justifyContent: "center",
                      paddingVertical: 7,
                      borderRadius: 9,
                      backgroundColor: selected ? "#DCEFE5" : "transparent",
                      gap: 3,
                    }}
                  >
                    <UIIcon
                      name={icon}
                      color={selected ? green : muted}
                      size={23}
                    />
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: selected ? "800" : "500",
                        color: selected ? green : ink,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
          </View>
        </KeyboardAvoidingView>
        {isOwner && quickIntake && <QuickIntake store={grant.id} readItems={()=>[...products(db),...archivedProducts(db)]} onSave={intakeSave} onClose={()=>setQuickIntake(false)}/>}
        <Sheet visible={expiryCamera} onClose={closeExpiryScanner}>
          <Text style={s.title}>Mahsulotni tekshirish</Text>
          {expiryCamera && (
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
                    "itf14",
                    "qr",
                    "datamatrix",
                  ],
                }}
                onBarcodeScanned={({ data, type }) =>
                  scanExpiry(scanCode(data, type))
                }
              />
              <View pointerEvents="none" style={s.scanFrame} />
            </View>
          )}
          <Text style={s.caption}>
            Shtrix-kodni skanerlang. Savatga qo‘shilmaydi, ombordagi partiyalar
            ko‘rsatiladi.
          </Text>
        </Sheet>
        <Sheet visible={!!batchEdit} onClose={() => setBatchEdit(undefined)}>
          {batchEdit && (
            <>
              <Text style={s.title}>{batchEdit.name}</Text>
              <Text style={s.caption}>
                Partiya: {quantityText(batchEdit, batchEdit.quantity)} ·{" "}
                {batchEdit.date || "Sana kiritilmagan"}
              </Text>
              <Text style={s.bold}>Yaroqlilik sanasi</Text>
              <TextInput
                style={s.input}
                placeholder="YYYY-MM-DD"
                value={batchDate}
                maxLength={10}
                onChangeText={setBatchDate}
                autoCapitalize="none"
              />
              <Text style={s.bold}>Shu sana tegishli mahsulot soni</Text>
              <TextInput
                style={s.input}
                keyboardType="decimal-pad"
                value={batchQty}
                onChangeText={setBatchQty}
              />
              <Text style={s.caption}>
                Partiyani bo‘lish mumkin. Sanani bo‘sh qoldirsangiz, muddat
                noma’lum bo‘ladi. Omborning umumiy qoldig‘i o‘zgarmaydi.
              </Text>
              <Button
                title="Muddatni saqlash"
                onPress={() =>
                  attempt(() => {
                    assignExpiry(
                      db,
                      batchEdit.code,
                      batchEdit.date,
                      batchDate,
                      parseQty(batchEdit, batchQty),
                    );
                    setBatchEdit(undefined);
                    refresh();
                  })
                }
              />
              <Button
                tone="danger"
                title="Partiyadan hisobdan chiqarish"
                onPress={() => {
                  const p = items.find((i) => i.code === batchEdit.code);
                  if (p) {
                    setBatchEdit(undefined);
                    openRemove(p, batchEdit);
                  }
                }}
              />
            </>
          )}
        </Sheet>
        <Sheet visible={!!remove} onClose={() => setRemove(undefined)}>
          {remove && (
            <>
              <Text style={s.title}>Mahsulotni olib tashlash</Text>
              <Text style={s.bold}>{remove.name}</Text>
              <Text style={s.caption}>
                Omborda {quantityText(remove, remove.stock)} mavjud.
              </Text>
              {removeBatch && (
                <Text style={s.caption}>
                  Tanlangan partiya: {removeBatch.date || "Sanasiz"} ·{" "}
                  {quantityText(removeBatch, removeBatch.quantity)}
                </Text>
              )}
              {!removeBatch && (
                <Text style={s.caption}>
                  Eng yaqin muddatli partiyadan boshlab hisobdan chiqariladi.
                  Muayyan partiya uchun Muddatlar bo‘limiga kiring.
                </Text>
              )}
              <TextInput
                style={s.input}
                value={removeQty}
                keyboardType="decimal-pad"
                placeholder={"Miqdor · " + (remove.unit || "dona")}
                onChangeText={(v) => {
                  setRemoveQty(v);
                  setRemoveArchive(false);
                }}
              />
              {(!removeBatch || removeBatch.quantity === remove.stock) && (
                <Button
                  tone="light"
                  title="Barcha qoldiqni hisobdan chiqarish va arxivlash"
                  onPress={() => {
                    setRemoveQty(decimal(remove, remove.stock));
                    setRemoveArchive(true);
                  }}
                />
              )}
              {removeArchive && (
                <Text style={{ color: "#a34332", fontSize: 13 }}>
                  Barcha qoldiq chiqarilib, mahsulot faol ro‘yxatdan olinadi.
                </Text>
              )}
              <Text style={s.caption}>Sababi</Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                {[
                  "Buzilgan",
                  "Muddati o‘tgan",
                  "Yo‘qolgan",
                  "Hisobni tuzatish",
                ].map((reason) => (
                  <Button
                    key={reason}
                    small
                    tone={removeReason === reason ? "green" : "light"}
                    title={reason}
                    onPress={() => setRemoveReason(reason)}
                  />
                ))}
              </View>
              <TextInput
                style={s.input}
                maxLength={200}
                placeholder="Sababni yozing"
                value={removeReason}
                onChangeText={setRemoveReason}
              />
              <Text style={s.bold}>
                Hisobdan chiqadigan tannarx:{" "}
                {money(
                  Number.isSafeInteger(safeQty(remove, removeQty)) &&
                    safeQty(remove, removeQty) >= 0 &&
                    safeQty(remove, removeQty) <=
                      (removeBatch?.quantity ?? remove.stock)
                    ? amount(remove, safeQty(remove, removeQty), remove.cost)
                    : 0,
                )}
              </Text>
              <Text style={s.caption}>
                Bu savdo hisoblanmaydi. Tannarx kunlik hisobotda alohida zarar
                sifatida ko‘rinadi.
              </Text>
              <Button
                tone="danger"
                title="Hisobdan chiqarish"
                onPress={saveRemoval}
              />
            </>
          )}
        </Sheet>
        <Sheet visible={!!editing} onClose={() => setEditing(undefined)}>
          {editing && (
            <>
              <Text style={s.title}>Mahsulotni tahrirlash</Text>
              <Text style={s.caption}>Shtrix-kod: {editing.code}</Text>
              <Text style={s.caption}>Nomi</Text>
              <TextInput
                style={s.input}
                value={editForm.name}
                onChangeText={(name) => setEditForm((v) => ({ ...v, name }))}
              />
              {groupFields()}
              <Text style={s.caption}>
                Sotish narxi / {editing.unit || "dona"}
              </Text>
              <TextInput
                style={s.input}
                keyboardType="number-pad"
                value={editForm.price}
                onChangeText={(price) => setEditForm((v) => ({ ...v, price }))}
              />
              <Text style={s.caption}>
                Kelish narxi{" "}
                {editing.stock && !editing.costPending ? "(qoldiq 0 bo‘lganda tahrirlanadi)" : ""}
              </Text>
              <TextInput
                style={s.input}
                keyboardType="number-pad"
                editable={editing.stock === 0 || !!editing.costPending}
                value={editForm.cost}
                onChangeText={(cost) => setEditForm((v) => ({ ...v, cost }))}
              />
              {scale(editing) === 1 && (
                <PackFields
                  editing
                  opt={editPack}
                  set={setEditPack}
                  stock=""
                  cost=""
                />
              )}
              <Text style={s.caption}>
                Eski savdo cheklaridagi narxlar saqlanadi.
              </Text>
              <Button
                title="O‘zgarishlarni saqlash"
                onPress={() => {
                  if (editLock.current) return;
                  editLock.current = true;
                  try {
                    if (current.current.basket[editing.code])
                      throw Error("Avval mahsulotni savatdan olib tashlang");
                    if (!editForm.cost.trim() || !editForm.price.trim())
                      throw Error("Narxlar kerak");
                    editProduct(db, editing.code, {
                      name: editForm.name,
                      category,
                      favorite: favorite ? 1 : 0,
                      price: parseMoney(editForm.price),
                      cost: parseMoney(editForm.cost),
                      pack:
                        editPack.kind === "dona"
                          ? null
                          : {
                              packKind: editPack.kind,
                              packPrice: parseMoney(editPack.price),
                              packSize: parseMoney(editPack.size),
                              packCode: editPack.code.trim(),
                            },
                    });
                    setEditing(undefined);
                    refresh();
                  } catch (e) {
                    editLock.current = false;
                    Alert.alert("Saqlanmadi", String(e));
                  }
                }}
              />
            </>
          )}
        </Sheet>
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
                Hozir: {quantityText(incoming, incoming.stock)} · Kelish narxi:{" "}
                {money(incoming.cost)}
              </Text>
              <Text style={s.caption}>
                Mavjud tannarx bo‘yicha kirim ·{" "}
                {inPack ? incoming.packKind : incoming.unit || "dona"}
              </Text>
              {!!incoming.packSize && (
                <Choices
                  values={["dona", incoming.packKind!]}
                  active={inPack ? incoming.packKind! : "dona"}
                  onPick={(v) => {
                    setInPack(v !== "dona");
                    setIncomingQty("");
                  }}
                />
              )}
              {inPack && /^\d+$/.test(incomingQty) && (
                <Text style={s.bold}>
                  Kirim · {Number(incomingQty) * incoming.packSize!} dona
                </Text>
              )}
              <TextInput
                style={s.input}
                placeholder="Kirim miqdori"
                keyboardType="decimal-pad"
                value={incomingQty}
                onChangeText={setIncomingQty}
              />
              <Text style={s.caption}>Yangi partiya muddati (ixtiyoriy)</Text>
              <TextInput
                style={s.input}
                value={incomingDate}
                onChangeText={setIncomingDate}
                maxLength={10}
                placeholder="YYYY-MM-DD"
              />
              <Button
                title="Kirimni saqlash"
                onPress={() => {
                  if (incomingLock.current) return;
                  incomingLock.current = true;
                  try {
                    restock(
                      db,
                      incoming.code,
                      parseQty(incoming, incomingQty) *
                        (inPack ? incoming.packSize! : 1),
                      incomingId.current,
                      incomingDate,
                    );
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
        <Sheet visible={!!photoTarget} onClose={closePhoto}>
          {photoTarget && (
            <>
              <Text style={s.title}>Mahsulot rasmi</Text>
              <Text style={s.bold}>{photoTarget.name}</Text>
              <Text style={s.caption}>{photoTarget.code}</Text>
              <PhotoPreview
                photo={
                  photoDraft
                    ? { source: "own", data: photoDraft }
                    : photoHidden
                      ? undefined
                      : catalogPhoto(catalogDb, photoTarget.code)
                }
              />
              {!!photoMessages[photoTarget.code] && (
                <Text style={s.caption}>{photoMessages[photoTarget.code]}</Text>
              )}
              <View style={s.row}>
                <View style={{ flex: 1 }}>
                  <Button
                    title="Kamera"
                    disabled={photoPickBusy}
                    onPress={() =>
                      pickPhoto("camera", "existing", photoTarget.code)
                    }
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    tone="light"
                    title="Galereya"
                    disabled={photoPickBusy}
                    onPress={() =>
                      pickPhoto("gallery", "existing", photoTarget.code)
                    }
                  />
                </View>
              </View>
              <Button
                title="Internetdan rasm qidirish"
                tone="light"
                disabled={photoPickBusy}
                onPress={() => {
                  lookupPhoto(photoTarget.code, true);
                }}
              />
              <Button
                title="Katalog rasmini ishlatish"
                tone="light"
                disabled={
                  photoPickBusy || !catalogPhoto(catalogDb, photoTarget.code)
                }
                onPress={() => {
                  setPhotoDraft(undefined);
                  setPhotoHidden(false);
                }}
              />
              <Button
                title="Rasmni olib tashlash"
                tone="neutral"
                disabled={photoPickBusy}
                onPress={() => {
                  setPhotoDraft(undefined);
                  setPhotoHidden(true);
                }}
              />
              <Button
                title="Rasmni saqlash"
                disabled={photoPickBusy}
                onPress={() =>
                  attempt(() => {
                    setProductPhoto(
                      db,
                      photoTarget.code,
                      photoDraft ?? null,
                      photoHidden,
                    );
                    setPhotoRevision((n) => n + 1);
                    closePhoto();
                  })
                }
              />
              <Text style={s.caption}>
                Rasmni o‘zgartirish mahsulot narxi, qoldiq va savdo tarixini
                o‘zgartirmaydi.
              </Text>
            </>
          )}
        </Sheet>
        <Sheet visible={!!picking} onClose={() => setPicking(undefined)}>
          {picking && (
            <SalePicker
              key={picking.p.code}
              p={picking.p}
              available={
                picking.subtract
                  ? state.basket[picking.p.code] || 0
                  : picking.p.stock - (state.basket[picking.p.code] || 0)
              }
              subtract={picking.subtract}
              onApply={(n, k) => {
                change(picking.p, picking.subtract ? -n : n, k);
                setPicking(undefined);
              }}
            />
          )}
        </Sheet>
        <Sheet visible={adding} onClose={closeProductForm}>
          <Text style={s.title}>Yangi mahsulot</Text>
          {!formCamera && (
            <>
              <Choices
                values={["Shtrix-kodli", "Kodsiz"]}
                active={opt.internal ? "Kodsiz" : "Shtrix-kodli"}
                onPick={(v) => {
                  const internal = v === "Kodsiz";
                  if (internal === opt.internal) return;
                  photoJob.current++;
                  setFormPhoto(undefined);
                  setOpt({ ...opt, internal });
                  setScanAdd(false);
                  setForm({
                    ...form,
                    code: internal
                      ? "00000" +
                        Date.now() +
                        String(Math.floor(Math.random() * 10000)).padStart(
                          4,
                          "0",
                        )
                      : "",
                  });
                }}
              />
              <Text style={s.bold}>O‘lchov birligi</Text>
              <Choices
                active={opt.unit}
                values={["dona", "kg", "l", "m"]}
                onPick={(v) => {
                  if (v !== opt.unit) {
                    setOpt({
                      ...newOptions,
                      internal: opt.internal,
                      unit: v as Unit,
                    });
                    setForm({ ...form, stock: "", cost: "", price: "" });
                  }
                }}
              />
              {opt.unit === "dona" && (
                <PackFields
                  opt={opt}
                  set={(o) => {
                    if (o.kind !== opt.kind)
                      setForm({ ...form, stock: "", cost: "" });
                    setOpt(o);
                  }}
                  scan={() => {
                    scanPack.current = true;
                    void openFormScanner();
                  }}
                  stock={form.stock}
                  cost={form.cost}
                />
              )}
            </>
          )}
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
                      "itf14",
                      "qr",
                      "datamatrix",
                    ],
                  }}
                  onBarcodeScanned={({ data, type }) =>
                    scannedFormCode(scanCode(data, type))
                  }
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
          ) : opt.internal ? null : (
            <Button
              title={
                form.code
                  ? "▥ Shtrix-kodni qayta skanerlash"
                  : "▥ Shtrix-kodni skanerlash"
              }
              tone="light"
              onPress={() => {
                scanPack.current = false;
                void openFormScanner();
              }}
            />
          )}
          <Text style={s.caption}>
            {opt.internal
              ? "Ichki kod avtomatik beriladi. Nom bilan qidiring."
              : "Dona shtrix-kodini kiriting yoki skanerlang."}
          </Text>
          {groupFields()}
          {(Object.keys(form) as (keyof typeof form)[]).map((k) => (
            <View key={k}>
              {!(opt.internal && k === "code") && (
                <>
                  <Text style={s.caption}>
                    {k === "stock"
                      ? "Miqdor · " +
                        (opt.kind === "dona" ? opt.unit : opt.kind)
                      : k === "cost"
                        ? "Kelish narxi / " +
                          (opt.kind === "dona" ? opt.unit : opt.kind)
                        : k === "price"
                          ? "Sotish narxi / " + opt.unit
                          : labels[k]}
                  </Text>
                  <TextInput
                    style={s.input}
                    keyboardType={
                      k === "name" || k === "expiry"
                        ? "default"
                        : k === "stock" && opt.unit !== "dona"
                          ? "decimal-pad"
                          : "number-pad"
                    }
                    placeholder={k === "expiry" ? "YYYY-MM-DD" : undefined}
                    maxLength={k === "expiry" ? 10 : undefined}
                    value={form[k]}
                    onChangeText={(v) => {
                      if (k === "code" && v !== form.code) {
                        photoJob.current++;
                        setFormPhoto(undefined);
                      }
                      setForm((prev) => ({ ...prev, [k]: v }));
                    }}
                    onEndEditing={
                      k === "code" ? () => lookupPhoto(form.code) : undefined
                    }
                  />
                </>
              )}
              {k === "code" && !formCamera && (
                <View style={{ gap: 8, marginTop: 10 }}>
                  <PhotoPreview
                    photo={
                      formPhoto?.code === form.code
                        ? { source: "own", data: formPhoto.data }
                        : readPhoto(form.code)
                    }
                  />
                  {!!photoMessages[form.code] && (
                    <Text style={s.caption}>{photoMessages[form.code]}</Text>
                  )}
                  <View style={s.row}>
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Kamera"
                        disabled={
                          photoPickBusy || !/^\d{1,32}$/.test(form.code)
                        }
                        onPress={() => pickPhoto("camera", "form", form.code)}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Button
                        tone="light"
                        title="Galereya"
                        disabled={
                          photoPickBusy || !/^\d{1,32}$/.test(form.code)
                        }
                        onPress={() => pickPhoto("gallery", "form", form.code)}
                      />
                    </View>
                  </View>
                  {!opt.internal && (
                    <Button
                      tone="light"
                      title="Internetdan rasm qidirish"
                      disabled={photoPickBusy || !form.code}
                      onPress={() => lookupPhoto(form.code, true)}
                    />
                  )}
                  {formPhoto && (
                    <Button
                      small
                      tone="neutral"
                      title="Tanlangan rasmni olib tashlash"
                      onPress={() => setFormPhoto(undefined)}
                    />
                  )}
                  <Text style={s.caption}>
                    Kamera yoki galereyadan mahsulot rasmini qo‘shing.
                  </Text>
                </View>
              )}
            </View>
          ))}
          <Button
            title="Saqlash"
            disabled={photoPickBusy || formCamera}
            onPress={() =>
              attempt(() => {
                if (!opt.internal && !form.code)
                  throw Error(
                    "Shtrix-kodni kiriting yoki Kodsiz tugmasini tanlang",
                  );
                if (!form.cost || !form.price || !form.stock)
                  throw Error("Narx va miqdorni to‘ldiring");
                const isPack = opt.kind !== "dona";
                const size = isPack ? parseMoney(opt.size) : 1;
                if (isPack && size < 2)
                  throw Error("O‘ramda kamida 2 dona bo‘lishi kerak");
                const p: Product = {
                  code: form.code,
                  name: form.name,
                  category,
                  favorite: favorite ? 1 : 0,
                  unit: opt.unit,
                  internal: opt.internal ? 1 : 0,
                  cost: Math.round(parseMoney(form.cost) / size),
                  price: parseMoney(form.price),
                  stock: parseQty({ unit: opt.unit }, form.stock) * size,
                  ...(opt.kind !== "dona"
                    ? {
                        packKind: opt.kind,
                        packSize: size,
                        packPrice: parseMoney(opt.price),
                        packCode: opt.code.trim(),
                      }
                    : {}),
                };
                add(
                  db,
                  p,
                  form.expiry,
                  formPhoto?.code === form.code ? formPhoto.data : undefined,
                );
                setPhotoRevision((n) => n + 1);
                refresh();
                closeProductForm();
                if (
                  scanAdd &&
                  p.stock > 0 &&
                  expiryStatus(expiryDate(form.expiry), today) !== "expired"
                ) {
                  if (scale(p) > 1) setTimeout(() => chooseSale(p), 400);
                  else change(p, 1);
                  setLastScanned(p.code);
                  patch({ query: "" });
                }
              })
            }
          />
        </Sheet>
        <Modal transparent visible={cloudBusy} onRequestClose={() => {}}>
          <View style={[s.overlay, { justifyContent: "center", padding: 24 }]}>
            <View style={s.list}>
              <ActivityIndicator size="large" color={green} />
              <Text style={s.bold}>Ma’lumotlar tayyorlanmoqda…</Text>
              <Text style={s.caption}>Amal tugaguncha kuting.</Text>
            </View>
          </View>
        </Modal>
        <Sheet
          visible={isOwner && discountOpen}
          onClose={() => setDiscountOpen(false)}
        >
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
        <Sheet visible={!!returnLine} onClose={() => setReturnLine(undefined)}>
          {returnLine && (
            <>
              <Text style={s.title}>Mahsulotni qaytarish</Text>
              <Text style={s.bold}>{returnLine.product.name}</Text>
              {!!returnLine.product.packs && (
                <Text style={s.caption}>
                  Donada qaytaring. Avval alohida donalar, keyin o‘ram narxidagi
                  donalar hisoblanadi.
                </Text>
              )}
              <Text style={s.caption}>
                Qaytarish mumkin:{" "}
                {quantityText(
                  returnLine.product,
                  returnLine.product.stock -
                    returned(returnLine.receipt, returnLine.product),
                )}
              </Text>
              <TextInput
                style={s.input}
                value={returnQty}
                keyboardType="decimal-pad"
                onChangeText={setReturnQty}
              />
              <Text style={s.bold}>
                Naqd qaytarish:{" "}
                {quote === undefined ? "Miqdorni tekshiring" : money(quote)}
              </Text>
              <Text style={s.caption}>
                Qaytgan mahsulotning haqiqiy yaroqlilik sanasi (ixtiyoriy)
              </Text>
              <TextInput
                style={s.input}
                placeholder="YYYY-MM-DD"
                value={refundDate}
                onChangeText={setRefundDate}
                maxLength={10}
              />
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
                      parseQty(returnLine.product, returnQty),
                      refundDate,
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
  root: { flex: 1, backgroundColor: "#F7F9F7" },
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
    backgroundColor: "white",
    borderTopWidth: 1,
    borderTopColor: "#DDE6DF",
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
