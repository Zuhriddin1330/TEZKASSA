import "react-native-url-polyfill/auto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import { secureSessionStorage } from "./secure-storage";
import {
  type AccountAccess,
  type StoreClaim,
  type AdminStore,
  type Member,
  uuidValid,
} from "./account-types";

export const authStorageKey = "tezkassa-auth-v09";
export const authStorage = secureSessionStorage(SecureStore, () =>
  Crypto.randomUUID(),
);
const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").trim();
const key = (
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
  ""
).trim();
function legacyAnon(value: string) {
  try {
    const p = value.split(".");
    if (p.length !== 3) return false;
    const alphabet =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const body = p[1].replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    let bytes = "",
      val = 0,
      bits = 0;
    for (const c of body) {
      const n = alphabet.indexOf(c);
      if (n < 0) return false;
      val = (val << 6) | n;
      bits += 6;
      if (bits >= 8) {
        bits -= 8;
        bytes += String.fromCharCode((val >> bits) & 255);
      }
    }
    return JSON.parse(bytes).role === "anon";
  } catch {
    return false;
  }
}
export const configured =
  /^https:\/\/[a-z0-9][a-z0-9-]*\.supabase\.co\/?$/i.test(url) &&
  !url.includes("YOUR_PROJECT") &&
  ((key.startsWith("sb_publishable_") &&
    key.length > 30 &&
    !key.includes("YOUR_KEY")) ||
    legacyAnon(key));
async function timedFetch(input: RequestInfo | URL, init?: RequestInit) {
  const ctl = new AbortController(),
    source = init?.signal;
  const stop = () => ctl.abort();
  if (source?.aborted) ctl.abort();
  else source?.addEventListener("abort", stop, { once: true });
  const target = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const timer = setTimeout(stop, target.includes("/functions/v1/birkassa-intake") ? 75000 : 20000);
  try {
    return await fetch(input, { ...init, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
    source?.removeEventListener("abort", stop);
  }
}
export const supabase: SupabaseClient | null = configured
  ? createClient(url, key, {
      global: { fetch: timedFetch },
      auth: {
        storage: authStorage,
        storageKey: authStorageKey,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;
export function client() {
  if (!supabase) throw Error("Supabase sozlanmagan");
  return supabase;
}
let devicePromise: Promise<string> | undefined;
export function deviceId() {
  if (!devicePromise)
    devicePromise = (async () => {
      const old = await SecureStore.getItemAsync("tezkassa.device.v09");
      if (old && uuidValid(old)) return old;
      const id = Crypto.randomUUID();
      await SecureStore.setItemAsync("tezkassa.device.v09", id);
      return id;
    })().catch((e) => {
      devicePromise = undefined;
      throw e;
    });
  return devicePromise;
}
export async function accessInfo(): Promise<AccountAccess> {
  const { data, error } = await client().rpc("tk_access");
  if (error)
    throw Error(
      "Hisob huquqlarini tekshirib bo‘lmadi. Internet va SQL sozlamasini tekshiring.",
    );
  if (!data || typeof data.admin !== "boolean" || !Array.isArray(data.stores))
    throw Error("Server sxemasi mos emas");
  return data;
}
export async function claimStore(
  id: string,
  claim: boolean,
): Promise<StoreClaim> {
  const { data, error } = await client().rpc("tk_claim_device", {
    p_store: id,
    p_device: await deviceId(),
    p_claim: claim,
  });
  if (error) throw Error("Do‘kon ruxsatini tekshirib bo‘lmadi");
  if (!data || typeof data.allowed !== "boolean")
    throw Error("Server javobi noto‘g‘ri");
  return data;
}
export async function adminList(): Promise<AdminStore[]> {
  const { data, error } = await client().rpc("tk_admin_list");
  if (error)
    throw Error("Admin ro‘yxati ochilmadi. Huquq yoki internetni tekshiring.");
  return data ?? [];
}
export async function teamList(store: string): Promise<Member[]> {
  const { data, error } = await client().rpc("tk_team", { p_store: store });
  if (error) throw Error("Xodimlar ro‘yxati ochilmadi");
  return data ?? [];
}
export async function adminUpdate(
  store: string,
  active: boolean | null,
  days = 0,
  release = false,
) {
  const { error } = await client().rpc("tk_admin_update_store", {
    p_store: store,
    p_active: active,
    p_extend_days: days,
    p_release: release,
  });
  if (error) throw Error("Do‘kon sozlamasi saqlanmadi");
}
export async function cashierActive(
  store: string,
  user: string,
  active: boolean,
) {
  const { error } = await client().rpc("tk_cashier_active", {
    p_store: store,
    p_user: user,
    p_active: active,
  });
  if (error) throw Error("Xodim holati o‘zgarmadi");
}
const errors: Record<string, string> = {
  AUTH_REQUIRED: "Qayta tizimga kiring.",
  ACCESS_DENIED: "Sizda bu amal uchun huquq yo‘q.",
  ADMIN_REQUIRED: "Administrator huquqi kerak.",
  OWNER_REQUIRED: "Do‘kon egasi huquqi kerak.",
  ACCOUNT_CREATE_FAILED_OR_EXISTS:
    "Bu email avval ro‘yxatga olingan yoki hisob yaratilmagan. Emailni tekshiring.",
  INVALID_EMAIL: "Email manzilini tekshiring.",
  INVALID_STORE: "Do‘kon nomi va kunlar sonini tekshiring.",
  CURRENT_PASSWORD:
    "Hozirgi vaqtinchalik parol noto‘g‘ri yoki yangi parol bilan bir xil.",
  PASSWORD_REQUIREMENTS:
    "Parol 12–72 belgidan iborat, harf va raqam bo‘lishi shart.",
  PASSWORD_CHANGED_RETRY:
    "Parol o‘zgargan bo‘lishi mumkin. Qayta urinib ko‘ring.",
  PROVISION_FAILED_CHECK_ADMIN:
    "Hisobni biriktirish yakunlanmadi. Supabase Authentication va do‘kon ro‘yxatini tekshiring.",
  RESET_FAILED_RETRY: "Parolni tiklash yakunlanmadi. Qayta urinib ko‘ring.",
};
export async function adminAction(body: Record<string, unknown>) {
  const { data, error } = await client().functions.invoke("tez-admin", {
    body,
  });
  if (error) {
    let code = "";
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function")
        code = (await ctx.json()).error ?? "";
    } catch {}
    throw Error(
      errors[code] ??
        "Server amali bajarilmadi. Internet yoki tez-admin funksiyasi deploy qilinganini tekshiring.",
    );
  }
  if (!data?.ok) throw Error(errors[data?.error] ?? "Server amali bajarilmadi");
  return data as {
    ok: true;
    email?: string;
    temporary_password?: string;
    store_id?: string;
  };
}
