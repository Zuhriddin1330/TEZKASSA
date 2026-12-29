import { receiptTitle, validateLogo } from "./receipt-brand.ts";
import { gross, detail } from "./units.ts";
import QRCode from "qrcode";
import type { Receipt } from "./ledger";
export const money = (n: number) =>
  n.toLocaleString("en-US").replace(/,/g, " ") + " so‘m";
export function receiptQR(r: Receipt) {
  const qr = QRCode.create("TEZKASSA:" + r.id, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  let path = "";
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (qr.modules.get(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
  return { size: n + 8, path };
}
const esc = (v: unknown) =>
  String(v).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  );
export function receiptHtml(r: Receipt) {
  const q = receiptQR(r);
  let logo = "";
  try {
    if (r.brandLogo)
      logo =
        '<p><img alt="Do‘kon logotipi" src="' +
        validateLogo(r.brandLogo) +
        '" style="max-width:36mm;max-height:22mm;object-fit:contain"/></p>';
  } catch {}
  return `<!doctype html><html><head><meta charset="utf-8"><style>@page{margin:6mm}body{font:12px Arial;color:#111;max-width:70mm;margin:auto}h2,p{text-align:center}table{width:100%;border-collapse:collapse}td,th{padding:6px 0;border-bottom:1px dashed #aaa;text-align:left;overflow-wrap:anywhere}td:last-child,th:last-child{text-align:right}.total{font-size:17px;font-weight:bold}</style></head><body>${logo}<h2>${esc(receiptTitle(r))}</h2><p>FISKAL CHEK EMAS${r.test ? "<br>SINOV CHEKI · SAVDO EMAS" : ""}<br>Chek № ${esc(r.id)}<br>${esc(new Date(r.time).toLocaleString())}</p><table><thead><tr><th>Mahsulot</th><th>Summa</th></tr></thead><tbody>${r.lines.map((p) => `<tr><td>${esc(p.name)}<br>${esc(detail(p))}</td><td>${money(gross(p))}</td></tr>`).join("")}</tbody></table><p>Jami: ${money(r.subtotal ?? r.total)}<br>Chegirma: ${money(r.discount ?? 0)}</p><p class="total">To‘lov: ${money(r.total)}</p><p>Naqd: ${money(r.cash)}<br>Qaytim: ${money(r.cash - r.total)}</p><p><svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 ${q.size} ${q.size}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="white"/><path d="${q.path}" fill="black"/></svg><br>Ichki chek kodi</p><p>Xaridingiz uchun rahmat!</p></body></html>`;
}
