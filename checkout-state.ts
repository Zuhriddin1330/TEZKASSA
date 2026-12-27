import type { Basket, Product } from "./ledger";
export type Checkout = {
  id: string;
  basket: Basket;
  cash: string;
  discount: string;
  query: string;
};
export function newId() {
  return (
    Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12)
  );
}
export function emptyCheckout(id = newId()): Checkout {
  return { id, basket: {}, cash: "", discount: "", query: "" };
}
export function changeQuantity(
  state: Checkout,
  product: Product,
  delta: number,
): Checkout {
  const quantity = (state.basket[product.code] ?? 0) + delta;
  if (!Number.isSafeInteger(quantity) || quantity > product.stock)
    throw Error("Qoldiq yetarli emas");
  const basket = { ...state.basket };
  if (quantity > 0) basket[product.code] = quantity;
  else delete basket[product.code];
  const discount = quantity <= 0 || delta < 0 ? "" : state.discount;
  return { ...state, basket, cash: "", discount };
}
export function parseMoney(input: string) {
  if (input === "") return 0;
  if (!/^\d+$/.test(input) || !Number.isSafeInteger(Number(input)))
    throw Error("Summani butun so‘mda kiriting");
  return Number(input);
}
