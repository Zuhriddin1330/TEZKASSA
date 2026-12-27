export type Product = {
  code: string;
  name: string;
  price: number;
  cost: number;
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
 CREATE INDEX IF NOT EXISTS refunds_sale ON refunds(sale_id,code);`);
}
export function products(db: DB) {
  return db.getAllSync<Product>("SELECT * FROM products ORDER BY name");
}
export function add(db: DB, p: Product) {
  if (
    !/^[0-9]{1,32}$/.test(p.code) ||
    !p.name.trim() ||
    !p.price ||
    ![p.price, p.cost, p.stock].every((x) => Number.isSafeInteger(x) && x >= 0)
  )
    throw Error("Nom, raqamli kod, narx va sonni tekshiring");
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
}
export function sell(
  db: DB,
  id: string,
  basket: Basket,
  cash: number,
  discount = 0,
): Receipt {
  db.execSync("BEGIN IMMEDIATE");
  try {
    const lines: Product[] = [];
    let total = 0,
      profit = 0;
    for (const [code, q] of Object.entries(basket)) {
      const [p] = db.getAllSync<Product>(
        "SELECT * FROM products WHERE code=?",
        code,
      );
      if (!p || !Number.isSafeInteger(q) || q < 1 || q > p.stock)
        throw Error("Omborda yetarli mahsulot yo‘q");
      lines.push({ ...p, stock: q });
      total += p.price * q;
      profit += (p.price - p.cost) * q;
      if (
        !Number.isSafeInteger(total) ||
        !Number.isSafeInteger(profit) ||
        !Number.isSafeInteger(p.cost * q)
      )
        throw Error("Summa juda katta");
      db.runSync("UPDATE products SET stock=stock-? WHERE code=?", q, code);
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
    .reduce((sum, p) => sum + p.price * p.stock, 0);
  const before = offset + already * line.price;
  const after = before + quantity * line.price;
  const allocated = (n: number) =>
    subtotal === 0
      ? 0
      : Number((BigInt(n) * BigInt(discount)) / BigInt(subtotal));
  const amount = quantity * line.price - (allocated(after) - allocated(before));
  return { amount, profit: amount - line.cost * quantity };
}
export function refund(
  db: DB,
  id: string,
  saleId: string,
  code: string,
  quantity: number,
): Refund {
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
      "SELECT * FROM products WHERE code=?",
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
    db.execSync("COMMIT");
    return result;
  } catch (e) {
    db.execSync("ROLLBACK");
    throw e;
  }
}
