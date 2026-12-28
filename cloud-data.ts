import { File, Paths } from "expo-file-system";
import {
  backupDatabaseAsync,
  openDatabaseAsync,
  type SQLiteDatabase,
} from "expo-sqlite";
import { randomUUID } from "expo-crypto";
import { client } from "./auth-client";
import { getSetting, initialize, setSetting } from "./ledger";
import { uuidValid } from "./account-types";

const maxBytes = 6 * 1024 * 1024;
const tables = [
  "products",
  "sales",
  "refunds",
  "expenses",
  "stock_movements",
  "archived_products",
  "expiry_batches",
];
function verifyStore(db: SQLiteDatabase, id: string) {
  if (!uuidValid(id) || getSetting(db, "store_id") !== id)
    throw Error("Zaxira do‘koni identifikatori mos emas.");
}
function assertEmpty(db: SQLiteDatabase) {
  for (const table of tables) {
    if (db.getFirstSync("SELECT 1 FROM " + table + " LIMIT 1"))
      throw Error(
        "Tiklash faqat bo‘sh do‘kon bazasida mumkin. Mavjud savdolar ustiga yozilmaydi.",
      );
  }
}
function verifySchema(db: SQLiteDatabase) {
  if (
    db.getFirstSync<{ quick_check: string }>("PRAGMA quick_check")
      ?.quick_check !== "ok"
  )
    throw Error("Zaxira fayli buzilgan.");
  for (const table of [...tables, "settings"]) {
    if (
      !db.getFirstSync(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",
        table,
      )
    )
      throw Error("Zaxira sxemasi mos emas: " + table);
  }
}
function clean(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {}
}
function tempFile() {
  return new File(Paths.cache, "tk-" + randomUUID() + ".sqlite");
}
export async function uploadCloudBackup(db: SQLiteDatabase, id: string) {
  verifyStore(db, id);
  if (!tables.some((t) => db.getFirstSync("SELECT 1 FROM " + t + " LIMIT 1")))
    throw Error("Bo‘sh do‘kon zaxirasi mavjud bulut nusxasini almashtirmaydi.");
  const file = tempFile();
  try {
    const copy = await openDatabaseAsync(
      file.name,
      { useNewConnection: true },
      Paths.cache.uri,
    );
    try {
      await backupDatabaseAsync({ sourceDatabase: db, destDatabase: copy });
      await copy.execAsync("PRAGMA journal_mode=DELETE");
      verifySchema(copy);
      verifyStore(copy, id);
    } finally {
      await copy.closeAsync();
    }
    if (!file.size || file.size > maxBytes)
      throw Error(
        "Bulut zaxirasi limiti 6 MB. Mahalliy zaxira faylini saqlang.",
      );
    const bytes = await file.arrayBuffer();
    const { error } = await client()
      .storage.from("tezkassa-backups")
      .upload(id + "/latest.sqlite", bytes, {
        upsert: true,
        contentType: "application/x-sqlite3",
      });
    if (error) throw Error("Bulutga saqlanmadi: " + error.message);
  } finally {
    clean(file);
  }
}
async function copyIntoEmpty(
  source: SQLiteDatabase,
  db: SQLiteDatabase,
  id: string,
) {
  assertEmpty(db);
  await backupDatabaseAsync({ sourceDatabase: source, destDatabase: db });
  initialize(db);
  setSetting(db, "store_id", id);
  setSetting(db, "printer", "null");
  setSetting(db, "airPrint", "null");
  setSetting(db, "printerWidth", "384");
}
export async function restoreCloudBackup(db: SQLiteDatabase, id: string) {
  verifyStore(db, id);
  assertEmpty(db);
  const { data, error } = await client()
    .storage.from("tezkassa-backups")
    .createSignedUrl(id + "/latest.sqlite", 120);
  if (error || !data?.signedUrl)
    throw Error("Bulut zaxirasi topilmadi yoki ruxsat yo‘q.");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 30000);
  const file = tempFile();
  try {
    const response = await fetch(data.signedUrl, { signal: ctl.signal });
    if (!response.ok) throw Error("Zaxirani yuklab bo‘lmadi.");
    const length = Number(response.headers.get("content-length"));
    if (length > maxBytes)
      throw Error("Zaxira hajmi ruxsat etilganidan katta.");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (
      bytes.length < 100 ||
      bytes.length > maxBytes ||
      String.fromCharCode(...bytes.slice(0, 16)) !== "SQLite format 3\0"
    )
      throw Error("SQLite zaxirasi noto‘g‘ri.");
    file.create({ overwrite: true });
    file.write(bytes);
    const source = await openDatabaseAsync(
      file.name,
      { useNewConnection: true },
      Paths.cache.uri,
    );
    try {
      verifySchema(source);
      verifyStore(source, id);
      await copyIntoEmpty(source, db, id);
    } finally {
      await source.closeAsync();
    }
  } finally {
    clearTimeout(timer);
    clean(file);
  }
}
export async function importLegacy(db: SQLiteDatabase, id: string) {
  verifyStore(db, id);
  assertEmpty(db);
  const source = await openDatabaseAsync("tezkassa.db", {
    useNewConnection: true,
  });
  try {
    if (
      !source.getFirstSync(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='products'",
      )
    )
      throw Error("Eski 0.8 ma’lumotlari topilmadi.");
    initialize(source);
    verifySchema(source);
    const previous = getSetting(source, "migrated_to"),
      marker = getSetting(source, "store_id");
    if ((previous && previous !== id) || (marker && marker !== id))
      throw Error("Eski ma’lumot boshqa do‘konga biriktirilgan.");
    if (
      !tables.some((t) =>
        source.getFirstSync("SELECT 1 FROM " + t + " LIMIT 1"),
      )
    )
      throw Error("Eski baza bo‘sh.");
    // Reserve source before copying; retries to the same store are allowed.
    setSetting(source, "migrated_to", id);
    setSetting(source, "store_id", id);
    await copyIntoEmpty(source, db, id);
  } finally {
    await source.closeAsync();
  }
}
