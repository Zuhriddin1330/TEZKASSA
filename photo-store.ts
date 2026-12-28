type DB = Pick<
  import("expo-sqlite").SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync"
>;
export const MAX_PHOTO_CHARS = 680000;
export type PhotoView = { data: string; source: "own" | "off"; url?: string };
export function validatePhoto(data: string) {
  if (
    data.length > MAX_PHOTO_CHARS ||
    !/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)
  )
    throw Error("Rasm formati yoki hajmi noto‘g‘ri.");
  const [prefix, body] = data.split(",", 2);
  if (
    body.length % 4 !== 0 ||
    (prefix.includes("jpeg")
      ? !body.startsWith("/9j/")
      : !body.startsWith("iVBORw0KGgo"))
  )
    throw Error("Yaroqli JPEG yoki PNG rasm kerak.");
  return data;
}
// Only standard GTINs with valid check digits are queried externally, never local arbitrary codes.
export function gtin(code: string) {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code) || /^0+$/.test(code))
    return undefined;
  const digits = [...code].map(Number);
  const sum = digits
    .slice(0, -1)
    .reverse()
    .reduce((n, d, i) => n + d * (i % 2 === 0 ? 3 : 1), 0);
  if ((10 - (sum % 10)) % 10 !== digits[digits.length - 1]) return undefined;
  return code.padStart(14, "0");
}
export function initializePhotos(db: DB) {
  db.execSync(
    "CREATE TABLE IF NOT EXISTS product_photos(code TEXT PRIMARY KEY REFERENCES products(code), data TEXT, hide_catalog INTEGER NOT NULL DEFAULT 0 CHECK(hide_catalog IN (0,1)))",
  );
}
export function localPhoto(db: DB, code: string) {
  return db.getAllSync<{ data: string | null; hide_catalog: number }>(
    "SELECT data,hide_catalog FROM product_photos WHERE code=?",
    code,
  )[0];
}
export function setProductPhoto(
  db: DB,
  code: string,
  data: string | null,
  hideCatalog = false,
) {
  if (
    !db.getAllSync<{ code: string }>(
      "SELECT code FROM products WHERE code=?",
      code,
    ).length
  )
    throw Error("Mahsulot topilmadi");
  if (data !== null) validatePhoto(data);
  if (data === null && !hideCatalog)
    db.runSync("DELETE FROM product_photos WHERE code=?", code);
  else
    db.runSync(
      "INSERT INTO product_photos(code,data,hide_catalog) VALUES(?,?,?) ON CONFLICT(code) DO UPDATE SET data=excluded.data,hide_catalog=excluded.hide_catalog",
      code,
      data,
      hideCatalog ? 1 : 0,
    );
}
// The public, barcode-only image cache is a separate database, never a merged business catalog.
export function initializeCatalog(db: DB) {
  db.execSync(
    "CREATE TABLE IF NOT EXISTS catalog_images(gtin TEXT PRIMARY KEY,data TEXT NOT NULL,url TEXT NOT NULL,updated INTEGER NOT NULL)",
  );
}
export function catalogPhoto(db: DB, code: string): PhotoView | undefined {
  const key = gtin(code);
  if (!key) return;
  const row = db.getAllSync<{ data: string; url: string }>(
    "SELECT data,url FROM catalog_images WHERE gtin=?",
    key,
  )[0];
  if (row) return { ...row, source: "off" };
}
export function catalogImageUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 800) return;
  // Only the provider's own product-image CDN; no arbitrary hosts, paths, query strings or redirects.
  if (
    /^https:\/\/images\.openfoodfacts\.org\/images\/products\/[0-9A-Za-z_./-]+\.(jpg|jpeg|png)$/i.test(
      value,
    ) &&
    !value.includes("..")
  )
    return value;
}
export function setCatalogPhoto(
  db: DB,
  code: string,
  data: string,
  url: string,
  now = Date.now(),
) {
  const key = gtin(code);
  if (!key || !catalogImageUrl(url)) throw Error("Katalog rasmi yaroqsiz");
  validatePhoto(data);
  db.runSync(
    "INSERT INTO catalog_images(gtin,data,url,updated) VALUES(?,?,?,?) ON CONFLICT(gtin) DO UPDATE SET data=excluded.data,url=excluded.url,updated=excluded.updated",
    key,
    data,
    url,
    now,
  );
}
export function displayedPhoto(
  local: DB,
  catalog: DB,
  code: string,
): PhotoView | undefined {
  const own = localPhoto(local, code);
  if (own?.data) return { data: own.data, source: "own" };
  if (own?.hide_catalog) return;
  return catalogPhoto(catalog, code);
}
