import { receiptTitle, validateLogo } from "./receipt-brand";
import { gross, detail, labelPayload } from "./units.ts";
import { requireOptionalNativeModule } from "expo";
import { PermissionsAndroid, Platform, Linking } from "react-native";
import QRCode from "qrcode";
import type { Receipt, Product } from "./ledger";
import { money } from "./receipt-format";
import { ensureJobActive } from "./print-job";
export type PrinterDevice = { name: string; address: string };
export type PrinterConfig = PrinterDevice & { width: 384 | 576 };
type PrinterModule = {
  printBranded?(
    address: string,
    header: string,
    logo: string,
    text: string,
    rows: string[],
    width: number,
  ): Promise<boolean>;
  paired(): Promise<PrinterDevice[]>;
  connect(address: string): Promise<boolean>;
  print(
    address: string,
    text: string,
    rows: string[],
    width: number,
  ): Promise<boolean>;
};
const native =
  Platform.OS === "android"
    ? requireOptionalNativeModule<PrinterModule>("TezkassaPrinter")
    : null;
export const directPrinterAvailable = !!native;
export async function openBluetoothSettings() {
  if (Platform.OS === "android")
    await Linking.sendIntent("android.settings.BLUETOOTH_SETTINGS");
  else await Linking.openSettings();
}
async function ready(signal?: AbortSignal) {
  if (signal) ensureJobActive(signal);
  if (!native)
    throw Error(
      "Bevosita Bluetooth uchun TEZKASSA Android development build kerak",
    );
  if (Platform.OS === "android" && Number(Platform.Version) >= 31) {
    if (
      (await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT,
      )) !== PermissionsAndroid.RESULTS.GRANTED
    )
      throw Error("Bluetooth ulanish ruxsatini bering");
  }
  if (signal) ensureJobActive(signal);
  return native;
}
export async function pairedPrinters(signal?: AbortSignal) {
  return (await ready(signal)).paired();
}
export async function checkPrinter(p: PrinterConfig, signal?: AbortSignal) {
  if (!(await (await ready(signal)).connect(p.address)))
    throw Error("Bluetooth ulanishi muvaffaqiyatsiz");
}
export async function testPrinter(p: PrinterConfig, signal?: AbortSignal) {
  await (
    await ready(signal)
  ).print(p.address, "TEZKASSA\nSinov cheki\nFISKAL CHEK EMAS", [], p.width);
}
export async function printBluetooth(
  p: PrinterConfig,
  r: Receipt,
  signal?: AbortSignal,
) {
  const text = [
    "FISKAL CHEK EMAS",
    ...(r.test ? ["SINOV CHEKI · SAVDO EMAS"] : []),
    "Chek № " + r.id,
    new Date(r.time).toLocaleString("uz-UZ", { timeZone: "Asia/Tashkent" }),
    "----------------------------",
    ...r.lines.flatMap((l) => [l.name, detail(l) + " = " + money(gross(l))]),
    "----------------------------",
    "Jami: " + money(r.subtotal ?? r.total),
    "Chegirma: " + money(r.discount ?? 0),
    "TO‘LOV: " + money(r.total),
    "Naqd: " + money(r.cash),
    "Qaytim: " + money(r.cash - r.total),
    "Xaridingiz uchun rahmat!",
    "Ichki chek kodi",
  ].join("\n");
  let logo = "";
  try {
    if (r.brandLogo) logo = validateLogo(r.brandLogo);
  } catch {}
  await printRaster(p, text, "TEZKASSA:" + r.id, signal, receiptTitle(r), logo);
}
export function printLabelBluetooth(
  p: PrinterConfig,
  item: Product,
  signal: AbortSignal,
) {
  return printRaster(
    p,
    item.name +
      "\n" +
      money(item.price) +
      " / " +
      (item.unit || "dona") +
      "\nTEZKASSA · Ichki kod",
    labelPayload(item),
    signal,
  );
}
async function printRaster(
  p: PrinterConfig,
  text: string,
  payload: string,
  signal?: AbortSignal,
  header?: string,
  logo = "",
) {
  const q = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const rows = Array.from({ length: q.modules.size }, (_, y) =>
    Array.from({ length: q.modules.size }, (_, x) =>
      q.modules.get(y, x) ? "1" : "0",
    ).join(""),
  );
  const module = await ready(signal);
  if (header && logo && !module.printBranded)
    throw Error(
      "Logotipli Bluetooth chek uchun TEZKASSA 1.1 APK versiyasini o‘rnating yoki tizim orqali chop eting.",
    );
  const success =
    header && module.printBranded
      ? await module.printBranded(p.address, header, logo, text, rows, p.width)
      : await module.print(
          p.address,
          header ? header + "\n" + text : text,
          rows,
          p.width,
        );
  if (!success) throw Error("Printer chekni qabul qilmadi");
}
