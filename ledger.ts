import {
  initializeReceiptBrand,
  getReceiptBrand,
  type ReceiptBrand,
} from "./receipt-brand.ts";
import {
  amount,
  gross,
  findCode,
  sameCode,
  qty,
  type Measure,
} from "./units.ts";
import {
  initializePhotos,
  setProductPhoto,
  validatePhoto,
} from "./photo-store.ts";
import { expiryDate } from "./expiry.ts";
import { storeDate } from "./daily-report.ts";
export type Product = Measure & {
  category?: string;
  favorite?: number;
  code: string;
  name: string;
  price: number;
  cost: number;
  /** New items may have unknown purchase cost; numeric zero is only a placeholder. */
  costPending?: number;
  stock: number;
};
export type Basket = Record<string, number>;
export type Receipt = {
  id: string;
  time: number;
  lines: Product[];
  total: number;
  profit: number;
  cash: number;
  subtotal?: number;
  discount?: number;
  test?: boolean;
  brand?: ReceiptBrand;
  /** Resolved only for preview/printing; excluded from the persisted sale JSON. */
  brandLogo?: string;
};
type DB = Pick<
  import("expo-sqlite").SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync"
>;
export function initialize(db: DB) {
  db.execSync(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS products(code TEXT PRIMARY KEY,name TEXT NOT NULL,price INTEGER,cost INTEGER,stock INTEGER CHECK(stock>=0));
 CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY, time INTEGER, receipt TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY, sale_id TEXT NOT NULL REFERENCES sales(id), code TEXT NOT NULL, quantity INTEGER NOT NULL CHECK(quantity>0), time INTEGER NOT NULL, amount INTEGER NOT NULL, profit INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS refunds_sale ON refunds(sale_id,code);
 CREATE TABLE IF NOT EXISTS archived_products(code TEXT PRIMARY KEY REFERENCES products(code), time INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS expenses(id TEXT PRIMARY KEY, time INTEGER NOT NULL, name TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0));
 CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS expiry_batches(code TEXT NOT NULL REFERENCES products(code),date TEXT NOT NULL DEFAULT '',quantity INTEGER NOT NULL CHECK(quantity>0),PRIMARY KEY(code,date));
 -- Migrate existing stock once, without inventing expiry dates.
 INSERT INTO expiry_batches(code,date,quantity)
 SELECT code,'',stock FROM products p WHERE stock>0 AND NOT EXISTS(SELECT 1 FROM expiry_batches b WHERE b.code=p.code);
 CREATE INDEX IF NOT EXISTS sales_time ON sales(time);
 CREATE INDEX IF NOT EXISTS expenses_time ON expenses(time);
 CREATE TABLE IF NOT EXISTS stock_movements(
  id INTEGER PRIMARY KEY AUTOINCREMENT, operation_id TEXT UNIQUE,
  code TEXT NOT NULL, name TEXT NOT NULL, time INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('opening','add','receive','sale','return','writeoff','edit','archive','restore')),
  quantity INTEGER NOT NULL, before_stock INTEGER NOT NULL, after_stock INTEGER NOT NULL,
  unit_cost INTEGER NOT NULL, unit_price INTEGER NOT NULL, reason TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS stock_movements_time ON stock_movements(time);
 CREATE INDEX IF NOT EXISTS stock_movements_code ON stock_movements(code,id);
 INSERT INTO stock_movements(operation_id,code,name,time,kind,quantity,before_stock,after_stock,unit_cost,unit_price,reason)
 SELECT 'opening:'||code,code,name,CAST(strftime('%s','now') AS INTEGER)*1000,'opening',stock,0,stock,cost,price,'Oldingi versiyadan boshlang‘ich qoldiq'
 FROM products p WHERE NOT EXISTS (SELECT 1 FROM stock_movements m WHERE m.code=p.code);`);
  db.execSync(`CREATE TABLE IF NOT EXISTS product_units(code TEXT PRIMARY KEY REFERENCES products(code),unit TEXT NOT NULL,internal INTEGER NOT NULL,packKind TEXT,packSize INTEGER,packPrice INTEGER,packCode TEXT UNIQUE);
  CREATE TABLE IF NOT EXISTS product_groups(code TEXT PRIMARY KEY REFERENCES products(code),category TEXT NOT NULL,favorite INTEGER NOT NULL);
  DROP VIEW IF EXISTS measured_products;
  CREATE VIEW measured_products AS SELECT p.*,CASE WHEN EXISTS (SELECT 1 FROM settings s WHERE s.key='pending-cost:'||p.code AND s.value='1') THEN 1 ELSE 0 END AS costPending,g.category,g.favorite, coalesce(u.unit,'dona') AS unit, u.internal,u.packKind,u.packSize,u.packPrice,u.packCode FROM products p LEFT JOIN product_units u ON u.code=p.code LEFT JOIN product_groups g ON g.code=p.code;`);
  initializePhotos(db);
  initializeReceiptBrand(db);
}
export function products(db: DB) {
  return db.getAllSync<Product>(
    "SELECT * FROM measured_products WHERE code NOT IN (SELECT code FROM archived_products) ORDER BY name",
  );
}
export type ExpiryBatch = Measure & {
  code: string;
  name: string;
  date: string;
  quantity: number;
  stock: number;
};
export function expiryBatches(db: DB): ExpiryBatch[] {
  return db.getAllSync<ExpiryBatch>(
    "SELECT b.code,p.name,b.date,b.quantity,p.stock,p.unit FROM expiry_batches b JOIN measured_products p ON p.code=b.code WHERE b.quantity>0 AND p.code NOT IN (SELECT code FROM archived_products) ORDER BY CASE WHEN b.date='' THEN 1 ELSE 0 END,b.date,p.name",
  );
}
function addBatch(db: DB, code: string, date: string, quantity: number) {
  if (quantity === 0) return;
  db.runSync(
    "INSERT INTO expiry_batches(code,date,quantity) VALUES(?,?,?) ON CONFLICT(code,date) DO UPDATE SET quantity=quantity+excluded.quantity",
    code,
    expiryDate(date),
    quantity,
  );
}
function takeBatch(db: DB, code: string, date: string, quantity: number) {
  const [b] = db.getAllSync<{ quantity: number }>(
    "SELECT quantity FROM expiry_batches WHERE code=? AND date=?",
    code,
    date,
  );
  if (
    !b ||
    !Number.isSafeInteger(quantity) ||
    quantity < 1 ||
    quantity > b.quantity
  )
    throw Error("Partiyada yetarli qoldiq yo‘q");
  if (quantity === b.quantity)
    db.runSync(
      "DELETE FROM expiry_batches WHERE code=? AND date=?",
      code,
      date,
    );
  else
    db.runSync(
      "UPDATE expiry_batches SET quantity=quantity-? WHERE code=? AND date=?",
      quantity,
      code,
      date,
    );
}
// FEFO: dated stock is taken first. A shopkeeper must physically select the earliest batch.
function takeStock(
  db: DB,
  code: string,
  quantity: number,
  specificDate?: string,
  sale = false,
) {
  const batches = db.getAllSync<{ date: string; quantity: number }>(
    "SELECT date,quantity FROM expiry_batches WHERE code=? ORDER BY CASE WHEN date='' THEN 1 ELSE 0 END,date",
    code,
  );
  if (sale && batches.some((b) => b.date && b.date < storeDate(Date.now())))
    throw Error(
      "Muddati o‘tgan mahsulot bor. Avval Ombor → Yaroqlilik muddati bo‘limida tekshiring.",
    );
  if (specificDate !== undefined) {
    takeBatch(db, code, expiryDate(specificDate), quantity);
    return;
  }
  let remaining = quantity;
  for (const b of batches) {
    const q = Math.min(remaining, b.quantity);
    if (q > 0) takeBatch(db, code, b.date, q);
    remaining -= q;
    if (!remaining) break;
  }
  if (remaining) throw Error("Partiya va ombor qoldig‘i mos emas");
}
export function assignExpiry(
  db: DB,
  code: string,
  fromDate: string,
  toDate: string,
  quantity: number,
) {
  const from = expiryDate(fromDate),
    to = expiryDate(toDate);
  if (!Number.isSafeInteger(quantity) || quantity < 1)
    throw Error("Miqdorni tekshiring");
  db.execSync("BEGIN IMMEDIATE");
  try {
    const p = getProduct(db, code);
    if (quantity > p.stock) throw Error("Omborda yetarli qoldiq yo‘q");
    if (from === to) {
      const [b] = db.getAllSync<{ quantity: number }>(
        "SELECT quantity FROM expiry_batches WHERE code=? AND date=?",
        code,
        from,
      );
      if (!b || quantity > b.quantity)
        throw Error("Partiyada yetarli qoldiq yo‘q");
    } else {
      takeBatch(db, code, from, quantity);
      addBatch(db, code, to, quantity);
      recordMovement(
        db,
        p,
        "edit",
        0,
        "Yaroqlilik: " +
          (from || "Kiritilmagan") +
          " → " +
          (to || "Kiritilmagan") +
          " · " +
          qty(p, quantity),
      );
    }
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function add(db: DB, p: Product, date = "", photo?: string) {
  if (photo !== undefined) validatePhoto(photo);
  const expiry = expiryDate(date);
  if (
    !/^[0-9]{1,32}$/.test(p.code) ||
    !p.name.trim() ||
    !p.price ||
    ![p.price, p.cost, p.stock].every((x) => Number.isSafeInteger(x) && x >= 0)
  )
    throw Error("Nom, raqamli kod, narx va sonni tekshiring");
  db.execSync("BEGIN IMMEDIATE");
  try {
    const list = db.getAllSync<Product>("SELECT * FROM measured_products");
    if (findCode(list, p.code)) throw Error("Kod allaqachon ishlatilgan");
    if (!["dona", "kg", "l", "m"].includes(p.unit ?? "dona"))
      throw Error("Birlik noto‘g‘ri");
    amount(p, p.stock, p.cost);
    amount(p, p.stock, p.price);
    if (p.packSize != null || p.packPrice != null || p.packCode || p.packKind) {
      if (
        (p.unit ?? "dona") !== "dona" ||
        !["blok", "quti"].includes(p.packKind || "") ||
        !Number.isSafeInteger(p.packSize) ||
        !(p.packSize! >= 2) ||
        !Number.isSafeInteger(p.packPrice) ||
        !(p.packPrice! > 0)
      )
        throw Error("O‘ram hajmi va narxini tekshiring");
      if (
        p.packCode &&
        (!/^\d{1,32}$/.test(p.packCode) ||
          sameCode(p.code, p.packCode) ||
          findCode(list, p.packCode))
      )
        throw Error("O‘ram kodi band yoki noto‘g‘ri");
    }
    if (
      !db.runSync(
        "INSERT INTO products VALUES(?,?,?,?,?) ON CONFLICT(code) DO NOTHING",
        p.code,
        p.name.trim(),
        p.price,
        p.cost,
        p.stock,
      ).changes
    )
      throw Error("Bu kod avval kiritilgan");
    db.runSync(
      "INSERT INTO product_units VALUES(?,?,?,?,?,?,?)",
      p.code,
      p.unit ?? "dona",
      p.internal ? 1 : 0,
      p.packKind ?? null,
      p.packSize ?? null,
      p.packPrice ?? null,
      p.packCode || null,
    );
    db.runSync(
      "INSERT INTO product_groups VALUES(?,?,?)",
      p.code,
      p.category?.trim() || "",
      p.favorite ? 1 : 0,
    );
    if (p.costPending) setSetting(db, "pending-cost:" + p.code, "1");
    addBatch(db, p.code, expiry, p.stock);
    if (photo !== undefined) setProductPhoto(db, p.code, photo);
    recordMovement(
      db,
      { ...p, name: p.name.trim(), stock: 0 },
      "add",
      p.stock,
      "Yangi mahsulot · muddat: " + (expiry || "kiritilmagan"),
      "add:" + p.code,
    );
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function sell(
  db: DB,
  id: string,
  basket: Basket,
  cash: number,
  discount = 0,
  packs: Basket = {},
  storeName = "BIRKASSA",
): Receipt {
  db.execSync("BEGIN IMMEDIATE");
  try {
    const lines: Product[] = [];
    let total = 0,
      profit = 0;
    for (const [code, q] of Object.entries(basket)) {
      const [p] = db.getAllSync<Product>(
        "SELECT * FROM measured_products WHERE code=? AND code NOT IN (SELECT code FROM archived_products)",
        code,
      );
      if (!p || !Number.isSafeInteger(q) || q < 1 || q > p.stock)
        throw Error("Omborda yetarli mahsulot yo‘q");
      const k = packs[code] ?? 0;
      const revenue = gross(p, q, k);
      if (!revenue) throw Error("Miqdor juda kichik");
      lines.push({ ...p, stock: q, packs: k });
      total += revenue;
      profit += revenue - amount(p, q, p.cost);
      if (!Number.isSafeInteger(total) || !Number.isSafeInteger(profit))
        throw Error("Summa juda katta");
      takeStock(db, code, q, undefined, true);
      db.runSync("UPDATE products SET stock=stock-? WHERE code=?", q, code);
      recordMovement(
        db,
        p,
        "sale",
        -q,
        "Savdo " + id,
        "sale:" + id + ":" + code,
      );
    }
    const subtotal = total;
    if (!Number.isSafeInteger(discount) || discount < 0 || discount > subtotal)
      throw Error("Chegirma jami summadan oshmasligi kerak");
    total -= discount;
    profit -= discount;
    if (!Number.isSafeInteger(profit)) throw Error("Summa juda katta");
    if (!lines.length || !Number.isSafeInteger(cash) || cash < total)
      throw Error("Naqd pul yetarli emas");
    const receipt = {
      id,
      time: Date.now(),
      lines,
      subtotal,
      discount,
      total,
      profit,
      cash,
      brand: getReceiptBrand(db, storeName),
    };
    db.runSync(
      "INSERT INTO sales VALUES(?,?,?)",
      id,
      receipt.time,
      JSON.stringify(receipt),
    );
    db.execSync("COMMIT");
    return receipt;
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}

export type Refund = {
  id: string;
  sale_id: string;
  code: string;
  quantity: number;
  time: number;
  amount: number;
  profit: number;
};
export function refunds(db: DB) {
  return db.getAllSync<Refund>("SELECT * FROM refunds ORDER BY time DESC");
}
export function returnQuote(
  receipt: Receipt,
  code: string,
  already: number,
  quantity: number,
) {
  const index = receipt.lines.findIndex((p) => p.code === code);
  const line = receipt.lines[index];
  if (
    !line ||
    !Number.isSafeInteger(quantity) ||
    !Number.isSafeInteger(already) ||
    already < 0 ||
    quantity < 1 ||
    already + quantity > line.stock
  )
    throw Error("Qaytarish miqdori sotilgan miqdordan oshmasin");
  const subtotal = receipt.subtotal ?? receipt.total;
  const discount = receipt.discount ?? 0;
  // Allocate discount by cumulative gross amount, so every partial return sums exactly.
  const offset = receipt.lines
    .slice(0, index)
    .reduce((sum, p) => sum + gross(p), 0);
  // Return loose pieces first. Allocate each remaining pack proportionally.
  const cumulative = (n: number) => {
    if (!line.packs) return amount(line, n, line.price);
    const loose = line.stock - line.packs * line.packSize!;
    return (
      Math.min(n, loose) * line.price +
      Number(
        (BigInt(Math.max(0, n - loose)) * BigInt(line.packPrice!)) /
          BigInt(line.packSize!),
      )
    );
  };
  const before = offset + cumulative(already);
  const after = offset + cumulative(already + quantity);
  const allocated = (n: number) =>
    subtotal === 0
      ? 0
      : Number((BigInt(n) * BigInt(discount)) / BigInt(subtotal));
  const paid = after - before - (allocated(after) - allocated(before));
  return {
    amount: paid,
    profit:
      paid -
      (amount(line, already + quantity, line.cost) -
        amount(line, already, line.cost)),
  };
}
export function refund(
  db: DB,
  id: string,
  saleId: string,
  code: string,
  quantity: number,
  date = "",
): Refund {
  const expiry = expiryDate(date);
  db.execSync("BEGIN IMMEDIATE");
  try {
    const [row] = db.getAllSync<{ receipt: string }>(
      "SELECT receipt FROM sales WHERE id=?",
      saleId,
    );
    if (!row) throw Error("Chek topilmadi");
    const [{ quantity: already }] = db.getAllSync<{ quantity: number }>(
      "SELECT COALESCE(SUM(quantity),0) quantity FROM refunds WHERE sale_id=? AND code=?",
      saleId,
      code,
    );
    const { amount, profit } = returnQuote(
      JSON.parse(row.receipt),
      code,
      already,
      quantity,
    );
    const [product] = db.getAllSync<Product>(
      "SELECT * FROM measured_products WHERE code=?",
      code,
    );
    if (!product || !Number.isSafeInteger(product.stock + quantity))
      throw Error("Ombor qoldig‘ini tekshiring");
    const result = {
      id,
      sale_id: saleId,
      code,
      quantity,
      time: Date.now(),
      amount,
      profit,
    };
    db.runSync(
      "INSERT INTO refunds VALUES(?,?,?,?,?,?,?)",
      id,
      saleId,
      code,
      quantity,
      result.time,
      amount,
      profit,
    );
    db.runSync(
      "UPDATE products SET stock=stock+? WHERE code=?",
      quantity,
      code,
    );
    addBatch(db, code, expiry, quantity);
    db.runSync("DELETE FROM archived_products WHERE code=?", code);
    recordMovement(
      db,
      product,
      "return",
      quantity,
      "Chek " + saleId + " · muddat: " + (expiry || "kiritilmagan"),
      "refund:" + id,
    );
    db.execSync("COMMIT");
    return result;
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}

export function archivedProducts(db: DB) {
  return db.getAllSync<Product>(
    "SELECT p.* FROM measured_products p JOIN archived_products a ON a.code=p.code ORDER BY p.name",
  );
}
export function archiveProduct(db: DB, code: string) {
  db.execSync("BEGIN IMMEDIATE");
  try {
    const p = getProduct(db, code);
    if (p.stock !== 0) throw Error("Avval qoldiqni hisobdan chiqaring");
    if (
      !db.runSync(
        "INSERT INTO archived_products VALUES(?,?) ON CONFLICT(code) DO NOTHING",
        code,
        Date.now(),
      ).changes
    )
      throw Error("Mahsulot avval arxivlangan");
    recordMovement(db, p, "archive", 0, "Faol ro‘yxatdan chiqarildi");
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function restoreProduct(db: DB, code: string) {
  db.execSync("BEGIN IMMEDIATE");
  try {
    const p = getProduct(db, code);
    if (db.runSync("DELETE FROM archived_products WHERE code=?", code).changes)
      recordMovement(db, p, "restore", 0, "Arxivdan tiklandi");
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function restock(
  db: DB,
  code: string,
  quantity: number,
  operationId?: string,
  date = "",
) {
  const expiry = expiryDate(date);
  if (!Number.isSafeInteger(quantity) || quantity <= 0)
    throw Error("Kirim soni musbat butun son bo‘lishi kerak");
  db.execSync("BEGIN IMMEDIATE");
  try {
    const [p] = db.getAllSync<Product>(
      "SELECT * FROM measured_products WHERE code=?",
      code,
    );
    if (!p || !Number.isSafeInteger(p.stock + quantity))
      throw Error("Qoldiq noto‘g‘ri");
    amount(p, p.stock + quantity, p.price);
    amount(p, p.stock + quantity, p.cost);
    db.runSync(
      "UPDATE products SET stock=stock+? WHERE code=?",
      quantity,
      code,
    );
    addBatch(db, code, expiry, quantity);
    db.runSync("DELETE FROM archived_products WHERE code=?", code);
    recordMovement(
      db,
      p,
      "receive",
      quantity,
      "Omborga kirim · muddat: " + (expiry || "kiritilmagan"),
      operationId ? "receive:" + operationId : undefined,
    );
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export type Expense = {
  id: string;
  time: number;
  name: string;
  amount: number;
};
export function expenses(db: DB) {
  return db.getAllSync<Expense>("SELECT * FROM expenses ORDER BY time DESC");
}
export function addExpense(
  db: DB,
  id: string,
  name: string,
  amount: number,
  time = Date.now(),
) {
  if (
    !name.trim() ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !Number.isSafeInteger(time)
  )
    throw Error("Xarajat nomi va summasini tekshiring");
  db.runSync(
    "INSERT INTO expenses VALUES(?,?,?,?)",
    id,
    time,
    name.trim(),
    amount,
  );
}
export function getSetting(db: DB, key: string) {
  return db.getAllSync<{ value: string }>(
    "SELECT value FROM settings WHERE key=?",
    key,
  )[0]?.value;
}
export function setSetting(db: DB, key: string, value: string) {
  db.runSync(
    "INSERT INTO settings VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
    key,
    value,
  );
}

export type MovementKind =
  | "opening"
  | "add"
  | "receive"
  | "sale"
  | "return"
  | "writeoff"
  | "edit"
  | "archive"
  | "restore";
export type StockMovement = Measure & {
  id: number;
  operation_id: string | null;
  code: string;
  name: string;
  time: number;
  kind: MovementKind;
  quantity: number;
  before_stock: number;
  after_stock: number;
  unit_cost: number;
  unit_price: number;
  reason: string;
};
function getProduct(db: DB, code: string) {
  const [p] = db.getAllSync<Product>(
    "SELECT * FROM measured_products WHERE code=?",
    code,
  );
  if (!p) throw Error("Mahsulot topilmadi");
  return p;
}
function recordMovement(
  db: DB,
  p: Product,
  kind: MovementKind,
  delta: number,
  reason: string,
  operationId?: string,
) {
  const next = p.stock + delta;
  if (!Number.isSafeInteger(delta) || !Number.isSafeInteger(next) || next < 0)
    throw Error("Qoldiq noto‘g‘ri");
  db.runSync(
    "INSERT INTO stock_movements(operation_id,code,name,time,kind,quantity,before_stock,after_stock,unit_cost,unit_price,reason) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    operationId ?? null,
    p.code,
    p.name,
    Date.now(),
    kind,
    delta,
    p.stock,
    next,
    p.cost,
    p.price,
    (reason.trim() + (p.costPending ? " · [COST_PENDING]" : "")),
  );
}
export function movements(db: DB) {
  return db.getAllSync<StockMovement>(
    "SELECT m.*,u.unit FROM stock_movements m LEFT JOIN product_units u ON m.code=u.code ORDER BY time DESC,id DESC",
  );
}
export function writeOff(
  db: DB,
  operationId: string,
  code: string,
  quantity: number,
  reason: string,
  archive = false,
  batchDate?: string,
) {
  if (
    !operationId ||
    !Number.isSafeInteger(quantity) ||
    quantity <= 0 ||
    !reason.trim() ||
    reason.length > 200
  )
    throw Error("Miqdor va sababni tekshiring");
  db.execSync("BEGIN IMMEDIATE");
  try {
    const p = getProduct(db, code);
    if (quantity > p.stock || !Number.isSafeInteger(quantity * p.cost))
      throw Error("Omborda yetarli qoldiq yo‘q");
    if (archive && quantity !== p.stock)
      throw Error("Arxivlash uchun barcha qoldiqni hisobdan chiqaring");
    takeStock(db, code, quantity, batchDate);
    db.runSync(
      "UPDATE products SET stock=stock-? WHERE code=?",
      quantity,
      code,
    );
    recordMovement(
      db,
      p,
      "writeoff",
      -quantity,
      reason +
        (batchDate === undefined
          ? ""
          : " · partiya: " + (batchDate || "sanasiz")),
      "writeoff:" + operationId,
    );
    if (archive) {
      db.runSync(
        "INSERT INTO archived_products VALUES(?,?) ON CONFLICT(code) DO NOTHING",
        code,
        Date.now(),
      );
      recordMovement(
        db,
        { ...p, stock: 0 },
        "archive",
        0,
        "Qoldiq hisobdan chiqarilgach arxivlandi",
        "archive:" + operationId,
      );
    }
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
export function editProduct(
  db: DB,
  code: string,
  changes: {
    name: string;
    price: number;
    cost: number;
    category?: string;
    favorite?: number;
    pack?: Measure | null;
  },
) {
  if (
    !changes.name.trim() ||
    !Number.isSafeInteger(changes.price) ||
    changes.price <= 0 ||
    !Number.isSafeInteger(changes.cost) ||
    changes.cost < 0
  )
    throw Error("Nom va narxlarni tekshiring");
  db.execSync("BEGIN IMMEDIATE");
  try {
    const p = getProduct(db, code);
    if (p.stock > 0 && !p.costPending && p.cost !== changes.cost)
      throw Error(
        "Mavjud qoldiq tannarxini o‘zgartirib bo‘lmaydi. Qoldiq 0 bo‘lganda yangi tannarx kiriting.",
      );
    amount(p, p.stock, changes.price);
    if (changes.category !== undefined || changes.favorite !== undefined)
      db.runSync(
        "INSERT OR REPLACE INTO product_groups VALUES(?,?,?)",
        code,
        (changes.category ?? p.category ?? "").trim(),
        (changes.favorite ?? p.favorite) ? 1 : 0,
      );
    if (changes.pack !== undefined && p.unit === "dona") {
      const next = changes.pack;
      if (next) {
        if (
          !["blok", "quti"].includes(next.packKind || "") ||
          !Number.isSafeInteger(next.packSize) ||
          !(next.packSize! >= 2) ||
          !Number.isSafeInteger(next.packPrice) ||
          !(next.packPrice! > 0)
        )
          throw Error("O‘ram hajmi va narxini tekshiring");
        if (
          next.packCode &&
          (!/^\d{1,32}$/.test(next.packCode) ||
            sameCode(code, next.packCode) ||
            findCode(
              db.getAllSync<Product>(
                "SELECT * FROM measured_products WHERE code<>?",
                code,
              ),
              next.packCode,
            ))
        )
          throw Error("O‘ram kodi band yoki noto‘g‘ri");
      }
      db.runSync(
        "INSERT INTO product_units VALUES(?,?,?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET packKind=excluded.packKind,packSize=excluded.packSize,packPrice=excluded.packPrice,packCode=excluded.packCode",
        code,
        "dona",
        p.internal || 0,
        next?.packKind ?? null,
        next?.packSize ?? null,
        next?.packPrice ?? null,
        next?.packCode || null,
      );
      if (
        (p.packSize || 0) !== (next?.packSize || 0) ||
        (p.packPrice || 0) !== (next?.packPrice || 0) ||
        (p.packCode || "") !== (next?.packCode || "") ||
        p.packKind !== (next?.packKind ?? null)
      )
        recordMovement(
          db,
          p,
          "edit",
          0,
          "O‘ram: " +
            (next
              ? next.packKind +
                " × " +
                next.packSize +
                " · " +
                next.packPrice +
                " so‘m"
              : "bekor qilindi"),
        );
    }
    if (p.costPending) db.runSync("DELETE FROM settings WHERE key=?", "pending-cost:" + code);
    if (
      p.costPending ||
      p.name !== changes.name.trim() ||
      p.cost !== changes.cost ||
      p.price !== changes.price
    ) {
      db.runSync(
        "UPDATE products SET name=?,price=?,cost=? WHERE code=?",
        changes.name.trim(),
        changes.price,
        changes.cost,
        code,
      );
      recordMovement(
        db,
        p,
        "edit",
        0,
        `Nom: ${p.name} → ${changes.name.trim()}; sotish: ${p.price} → ${changes.price}; tannarx: ${p.cost} → ${changes.cost}`,
      );
    }
    db.execSync("COMMIT");
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
