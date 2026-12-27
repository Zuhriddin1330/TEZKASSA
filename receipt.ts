import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { Receipt } from "./ledger";
import { receiptHtml } from "./receipt-format";
export { money, receiptQR } from "./receipt-format";
export async function printReceipt(r: Receipt) {
  await Print.printAsync({ html: receiptHtml(r) });
}
export async function shareReceipt(r: Receipt) {
  if (!(await Sharing.isAvailableAsync()))
    throw Error("PDF ulashish mavjud emas");
  const file = await Print.printToFileAsync({ html: receiptHtml(r) });
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/pdf",
    dialogTitle: "TEZKASSA cheki",
  });
}
