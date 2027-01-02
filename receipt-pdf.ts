import { receiptTitle, validateLogo } from "./receipt-brand.ts";
import { gross, detail, labelPayload } from "./units.ts";
import { PDFDocument, rgb, type PDFFont } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import QRCode from "qrcode";
import type { Receipt, Product } from "./ledger";
import receiptFont from "./assets/receipt-font.ts";
import { money } from "./receipt-format.ts";

type TextRow = {
  kind: "text";
  text: string;
  size: number;
  center?: boolean;
  after?: number;
};
type Row = TextRow | { kind: "rule" } | { kind: "qr" };
export function receiptRows(r: Receipt): Row[] {
  return [
    { kind: "text", text: receiptTitle(r), size: 17, center: true, after: 3 },
    { kind: "text", text: "FISKAL CHEK EMAS", size: 9, center: true },
    ...(r.test
      ? [
          {
            kind: "text" as const,
            text: "SINOV CHEKI · SAVDO EMAS",
            size: 10,
            center: true,
          },
        ]
      : []),
    { kind: "text", text: "Chek № " + r.id, size: 9, center: true },
    {
      kind: "text",
      text: new Date(r.time).toLocaleString("uz-UZ", {
        timeZone: "Asia/Tashkent",
      }),
      size: 9,
      center: true,
      after: 5,
    },
    { kind: "rule" },
    ...r.lines.flatMap((p) => [
      { kind: "text" as const, text: p.name, size: 11 },
      {
        kind: "text" as const,
        text: detail(p) + " = " + money(gross(p)),
        size: 9,
        after: 5,
      },
    ]),
    { kind: "rule" },
    { kind: "text", text: "Jami: " + money(r.subtotal ?? r.total), size: 10 },
    { kind: "text", text: "Chegirma: " + money(r.discount ?? 0), size: 10 },
    { kind: "text", text: "TO‘LOV: " + money(r.total), size: 13, after: 4 },
    { kind: "text", text: "Naqd: " + money(r.cash), size: 10 },
    {
      kind: "text",
      text: "Qaytim: " + money(r.cash - r.total),
      size: 10,
      after: 5,
    },
    { kind: "qr" },
    { kind: "text", text: "Ichki chek kodi", size: 9, center: true },
    { kind: "text", text: "Xaridingiz uchun rahmat!", size: 10, center: true },
  ];
}
function wrap(font: PDFFont, text: string, size: number, maxWidth: number) {
  const allowed = new Set(font.getCharacterSet());
  const clean = Array.from(text.normalize("NFC"), (c) =>
    allowed.has(c.codePointAt(0)!) ? c : "?",
  ).join("");
  const out: string[] = [];
  let line = "";
  const fits = (text: string) => font.widthOfTextAtSize(text, size) <= maxWidth;
  for (const word of clean.split(/\s+/)) {
    if (!word) continue;
    const candidate = line ? line + " " + word : word;
    if (fits(candidate)) {
      line = candidate;
      continue;
    }
    if (line) {
      out.push(line);
      line = "";
    }
    if (fits(word)) {
      line = word;
      continue;
    }
    for (const c of word) {
      if (line && !fits(line + c)) {
        out.push(line);
        line = "";
      }
      line += c;
    }
  }
  if (line || !out.length) out.push(line);
  return out;
}
export async function createReceiptPdf(
  r: Receipt,
  widthMm: 58 | 80 = 58,
): Promise<Uint8Array> {
  return renderPdf(receiptRows(r), "TEZKASSA:" + r.id, widthMm, r.brandLogo);
}
export function createLabelPdf(p: Product, widthMm: 58 | 80) {
  return renderPdf(
    [
      { kind: "text", text: p.name, size: 14, center: true },
      {
        kind: "text",
        text: money(p.price) + " / " + (p.unit || "dona"),
        size: 12,
        center: true,
        after: 4,
      },
      { kind: "qr" },
      { kind: "text", text: "BIRKASSA · Ichki kod", size: 8, center: true },
    ],
    labelPayload(p),
    widthMm,
  );
}
async function renderPdf(
  rows: Row[],
  payload: string,
  widthMm: 58 | 80,
  logoData?: string,
) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(receiptFont, { subset: true });
  const width = (widthMm * 72) / 25.4,
    margin = 10,
    contentWidth = width - 2 * margin;
  let logo: Awaited<ReturnType<typeof doc.embedJpg>> | undefined;
  if (logoData) {
    try {
      const data = validateLogo(logoData);
      logo = await (data.startsWith("data:image/png")
        ? doc.embedPng(data)
        : doc.embedJpg(data));
    } catch {
      /* A damaged image must not prevent printing a saved sale. */
    }
  }
  const logoScale = logo
    ? Math.min(contentWidth / logo.width, 92 / logo.width, 60 / logo.height)
    : 0;
  const logoHeight = logo ? logo.height * logoScale + 8 : 0;
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const qrWidth = Math.min(contentWidth - 6, 94);
  // Compose pages in chunks so long receipts remain printable on Android.
  const maxHeight = 720;
  const pages: {
    rows: { row: Row; lines?: string[]; height: number }[];
    height: number;
  }[] = [];
  let current = {
    rows: [] as { row: Row; lines?: string[]; height: number }[],
    height: 2 * margin + logoHeight,
  };
  for (const row of rows) {
    if (row.kind === "text") {
      const lines = wrap(font, row.text, row.size, contentWidth);
      for (const [i, line] of lines.entries()) {
        const height =
          row.size + 4 + (i === lines.length - 1 ? (row.after ?? 0) : 0);
        if (current.rows.length && current.height + height > maxHeight) {
          pages.push(current);
          current = { rows: [], height: 2 * margin };
        }
        current.rows.push({ row, lines: [line], height });
        current.height += height;
      }
    } else {
      const height = row.kind === "qr" ? qrWidth + 8 : 8;
      if (current.rows.length && current.height + height > maxHeight) {
        pages.push(current);
        current = { rows: [], height: 2 * margin };
      }
      current.rows.push({ row, height });
      current.height += height;
    }
  }
  if (current.rows.length) pages.push(current);
  for (const [index, chunk] of pages.entries()) {
    const page = doc.addPage([width, chunk.height]);
    let y = chunk.height - margin;
    if (index === 0 && logo) {
      const w = logo.width * logoScale,
        h = logo.height * logoScale;
      page.drawImage(logo, {
        x: (width - w) / 2,
        y: y - h,
        width: w,
        height: h,
      });
      y -= logoHeight;
    }
    for (const item of chunk.rows) {
      const { row, height } = item;
      if (row.kind === "text") {
        const line = item.lines![0];
        const x = row.center
          ? Math.max(
              margin,
              (width - font.widthOfTextAtSize(line, row.size)) / 2,
            )
          : margin;
        page.drawText(line, {
          x,
          y: y - row.size,
          size: row.size,
          font,
          color: rgb(0.06, 0.09, 0.09),
        });
      } else if (row.kind === "rule") {
        page.drawLine({
          start: { x: margin, y: y - 3 },
          end: { x: width - margin, y: y - 3 },
          color: rgb(0.3, 0.3, 0.3),
          thickness: 0.5,
        });
      } else {
        const step = qrWidth / (qr.modules.size + 8),
          x0 = (width - qrWidth) / 2 + 4 * step,
          top = y - 4 * step;
        for (let row = 0; row < qr.modules.size; row++)
          for (let col = 0; col < qr.modules.size; col++)
            if (qr.modules.get(row, col)) {
              page.drawRectangle({
                x: x0 + col * step,
                y: top - (row + 1) * step,
                width: step,
                height: step,
                color: rgb(0, 0, 0),
              });
            }
      }
      y -= height;
    }
  }
  doc.setTitle(payload);
  return doc.save();
}
