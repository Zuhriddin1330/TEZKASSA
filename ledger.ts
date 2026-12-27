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
};
type DB = Pick<
  import("expo-sqlite").SQLiteDatabase,
  "execSync" | "runSync" | "getAllSync"
>;
export function initialize(db: DB) {
  db.execSync(`PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS products(code TEXT PRIMARY KEY,name TEXT NOT NULL,price INTEGER,cost INTEGER,stock INTEGER CHECK(stock>=0));
 CREATE TABLE IF NOT EXISTS sales(id TEXT PRIMARY KEY, time INTEGER, receipt TEXT NOT NULL);`);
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
    if (!lines.length || !Number.isSafeInteger(cash) || cash < total)
      throw Error("Naqd pul yetarli emas");
    const receipt = { id, time: Date.now(), lines, total, profit, cash };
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
