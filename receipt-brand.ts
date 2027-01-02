import { validatePhoto } from "./photo-store.ts";
import type { Receipt } from "./ledger";
type DB = Pick<
  import("expo-sqlite").SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync"
>;

export type ReceiptBrand = { name: string; logoId?: number };
export const brandName = (value: string) =>
  value
    .replace(/[\x00-\x1f\x7f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
export const MAX_LOGO_CHARS = 100000;
export function validateLogo(data: string) {
  validatePhoto(data);
  if (data.length > MAX_LOGO_CHARS)
    throw Error("Logotip juda katta. Kichikroq rasm tanlang.");
  return data;
}

export function initializeReceiptBrand(db: DB) {
  db.execSync(
    "CREATE TABLE IF NOT EXISTS receipt_logos(id INTEGER PRIMARY KEY, data TEXT NOT NULL UNIQUE)",
  );
}
export function getReceiptBrand(db: DB, fallback = "BIRKASSA"): ReceiptBrand {
  const name = brandName(fallback) || "BIRKASSA";
  try {
    const value = db.getAllSync<{ value: string }>(
      "SELECT value FROM settings WHERE key='receipt_brand'",
    )[0]?.value;
    if (!value) return { name };
    const b = JSON.parse(value);
    return {
      name: typeof b.name === "string" ? brandName(b.name) || name : name,
      ...(Number.isSafeInteger(b.logoId) && b.logoId > 0
        ? { logoId: b.logoId }
        : {}),
    };
  } catch {
    return { name };
  }
}
export function getReceiptLogo(db: DB, id?: number) {
  if (!id || !Number.isSafeInteger(id) || id < 1) return undefined;
  const data = db.getAllSync<{ data: string }>(
    "SELECT data FROM receipt_logos WHERE id=?",
    id,
  )[0]?.data;
  try {
    return data ? validateLogo(data) : undefined;
  } catch {
    return undefined;
  }
}
// Logos are immutable and deduplicated per store. Historical receipts reference IDs,
// so backup size doesn't increase by the full image with each sale.
export function saveReceiptBrand(db: DB, name: string, logo?: string) {
  const cleaned = brandName(name);
  if (!cleaned) throw Error("Chek uchun do‘kon nomini kiriting.");
  if (logo) validateLogo(logo);
  db.execSync("BEGIN IMMEDIATE");
  try {
    let logoId: number | undefined;
    if (logo) {
      db.runSync("INSERT OR IGNORE INTO receipt_logos(data) VALUES(?)", logo);
      logoId = db.getAllSync<{ id: number }>(
        "SELECT id FROM receipt_logos WHERE data=?",
        logo,
      )[0].id;
    }
    const b: ReceiptBrand = { name: cleaned, ...(logoId ? { logoId } : {}) };
    db.runSync(
      "INSERT INTO settings VALUES('receipt_brand',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      JSON.stringify(b),
    );
    db.execSync("COMMIT");
    return b;
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function receiptWithBrand(
  db: DB,
  r: Receipt,
  fallback?: string,
): Receipt {
  // Older receipts predate branding; use the registered shop name and no new logo.
  const brand = r.brand ?? { name: brandName(fallback || "") || "BIRKASSA" };
  return { ...r, brand, brandLogo: getReceiptLogo(db, brand.logoId) };
}
export function receiptTitle(r: Receipt) {
  return brandName(r.brand?.name || "") || "BIRKASSA";
}
