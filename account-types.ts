export type StoreRole = "owner" | "cashier";
export type StoreEntry = {
  id: string;
  code: string;
  name: string;
  role: StoreRole;
  active: boolean;
  valid_until: string;
  must_change_password: boolean;
  device_bound: boolean;
};
export type Member = {
  user_id: string;
  email: string;
  role: StoreRole;
  active: boolean;
  must_change_password: boolean;
};
export type AdminStore = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  valid_until: string;
  device_bound: boolean;
  members: Member[];
};
export type AccountAccess = {
  admin: boolean;
  email: string | null;
  stores: StoreEntry[];
};
export type StoreGrant = {
  allowed: true;
  id: string;
  code: string;
  name: string;
  role: StoreRole;
  valid_until: string;
  server_time: string;
};
export type StoreClaim = StoreGrant | { allowed: false; reason: string };
export const uuidValid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
export function storeDatabaseName(storeId: string) {
  if (!uuidValid(storeId)) throw Error("Do‘kon identifikatori noto‘g‘ri");
  return "tezkassa-store-" + storeId.toLowerCase() + ".db";
}
export const offlineLimitMs = 4 * 60 * 60 * 1000;
export function accessDeadline(grant: StoreGrant, now = Date.now()) {
  const remaining =
    Date.parse(grant.valid_until) - Date.parse(grant.server_time);
  return (
    now +
    Math.max(
      0,
      Math.min(offlineLimitMs, Number.isFinite(remaining) ? remaining : 0),
    )
  );
}
export const denyMessage = (reason: string) =>
  (
    ({
      AUTH: "Qayta kiring.",
      MEMBER: "Hisobingiz faolsizlantirilgan yoki do‘konga biriktirilmagan.",
      STORE: "Do‘kon nofaol. Administrator bilan bog‘laning.",
      EXPIRED: "Obuna muddati tugagan. Administrator bilan bog‘laning.",
      PASSWORD: "Avval yangi parol belgilang.",
      UNBOUND: "Avval do‘kon egasi ushbu telefonni kassaga bog‘lashi kerak.",
      DEVICE:
        "Do‘kon boshqa telefonga bog‘langan. 0.9 da bir do‘kon uchun bitta faol kassa telefoni. Administrator bilan bog‘laning.",
    }) as Record<string, string>
  )[reason] ?? "Kirish huquqi tasdiqlanmadi.";
