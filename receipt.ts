import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { File, Paths } from "expo-file-system";
import type { Receipt, Product } from "./ledger";
import { createReceiptPdf, createLabelPdf } from "./receipt-pdf";
import { ensureJobActive } from "./print-job";
export { money, receiptQR } from "./receipt-format";
async function pdfFile(r: Receipt, width: 58 | 80, signal: AbortSignal) {
  ensureJobActive(signal);
  const bytes = await createReceiptPdf(r, width);
  ensureJobActive(signal);
  const name =
    "BIRKASSA-" +
    r.id.replace(/[^a-zA-Z0-9_-]/g, "_") +
    "-" +
    Date.now() +
    ".pdf";
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(bytes);
  ensureJobActive(signal);
  return file;
}
export async function printReceipt(
  r: Receipt,
  width: 58 | 80,
  signal: AbortSignal,
  printerUrl?: string,
) {
  const file = await pdfFile(r, width, signal);
  ensureJobActive(signal);
  // Passing a completed local PDF bypasses Android WebView HTML rendering.
  await Print.printAsync({
    uri: file.uri,
    ...(printerUrl ? { printerUrl } : {}),
  });
}
export async function shareReceipt(
  r: Receipt,
  width: 58 | 80,
  signal: AbortSignal,
) {
  if (!(await Sharing.isAvailableAsync()))
    throw Error("PDF ulashish mavjud emas");
  const file = await pdfFile(r, width, signal);
  ensureJobActive(signal);
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/pdf",
    dialogTitle: "BIRKASSA cheki",
  });
}

export async function printLabel(
  item: Product,
  width: 58 | 80,
  signal: AbortSignal,
  printerUrl?: string,
) {
  const bytes = await createLabelPdf(item, width);
  ensureJobActive(signal);
  const file = new File(Paths.cache, "TK-label-" + Date.now() + ".pdf");
  file.create({ overwrite: true });
  file.write(bytes);
  ensureJobActive(signal);
  await Print.printAsync({
    uri: file.uri,
    ...(printerUrl ? { printerUrl } : {}),
  });
}
