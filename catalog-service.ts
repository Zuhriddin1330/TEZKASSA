import { catalogImageUrl, gtin, validatePhoto } from "./photo-store.ts";
const agent = "TEZKASSA/0.8 (https://github.com/Zuhriddin1330/TEZKASSA)";
const alphabet =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const MAX_BYTES = 500000;
export function base64Bytes(bytes: Uint8Array) {
  let value = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n =
      (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    value +=
      alphabet[(n >> 18) & 63] +
      alphabet[(n >> 12) & 63] +
      (i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : "=") +
      (i + 2 < bytes.length ? alphabet[n & 63] : "=");
  }
  return value;
}
export function catalogProductImage(
  code: string,
  json: unknown,
): string | undefined {
  if (!gtin(code) || typeof json !== "object" || json === null) return;
  const data = json as {
    status?: number;
    code?: unknown;
    product?: {
      code?: unknown;
      image_front_small_url?: unknown;
      image_front_url?: unknown;
    };
  };
  if (data.status !== 1 || !data.product) return;
  const actual = data.product.code ?? data.code;
  if (typeof actual !== "string" || gtin(actual) !== gtin(code)) return;
  return (
    catalogImageUrl(data.product.image_front_small_url) ??
    catalogImageUrl(data.product.image_front_url)
  );
}
export async function fetchCatalogPhoto(
  code: string,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
) {
  if (!gtin(code)) return;
  const query =
    "https://world.openfoodfacts.org/api/v2/product/" +
    encodeURIComponent(code) +
    "?fields=code,image_front_small_url,image_front_url";
  const response = await fetcher(query, {
    headers: { "User-Agent": agent, Accept: "application/json" },
    signal,
    redirect: "error",
  });
  if (response.status === 404) return;
  if (!response.ok) throw Error("Katalog vaqtincha ishlamayapti");
  const url = catalogProductImage(code, await response.json());
  if (!url) return;
  const image = await fetcher(url, {
    headers: { "User-Agent": agent, Accept: "image/jpeg,image/png" },
    signal,
    redirect: "error",
  });
  if (!image.ok) throw Error("Katalog rasmini yuklab bo‘lmadi");
  if (image.url && !catalogImageUrl(image.url))
    throw Error("Rasm manzili yaroqsiz");
  if (Number(image.headers.get("content-length")) > MAX_BYTES)
    throw Error("Katalog rasmi juda katta");
  const bytes = new Uint8Array(await image.arrayBuffer());
  if (bytes.length > MAX_BYTES || !bytes.length)
    throw Error("Katalog rasmi yaroqsiz yoki juda katta");
  const mime =
    bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      ? "jpeg"
      : bytes[0] === 137 &&
          bytes[1] === 80 &&
          bytes[2] === 78 &&
          bytes[3] === 71
        ? "png"
        : undefined;
  if (!mime) throw Error("Katalog rasmi yaroqsiz");
  return {
    data: validatePhoto("data:image/" + mime + ";base64," + base64Bytes(bytes)),
    url,
  };
}
