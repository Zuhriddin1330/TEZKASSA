// Calendar dates are inclusive and independent of the device's local timezone.
export function expiryDate(value: string): string {
  const date = value.trim();
  if (!date) return "";
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    date.slice(0, 4) < "1900" ||
    date.slice(0, 4) > "9999"
  )
    throw Error("Sanani YYYY-MM-DD shaklida kiriting (masalan 2027-01-15)");
  const time = Date.parse(date + "T00:00:00Z");
  if (
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== date
  )
    throw Error("Yaroqlilik sanasi noto‘g‘ri");
  return date;
}
export function offsetDate(date: string, days: number) {
  if (!expiryDate(date)) throw Error("Sana kerak");
  return new Date(Date.parse(date + "T00:00:00Z") + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function expiryDays(date: string, today: string) {
  if (!date) return null;
  return Math.round(
    (Date.parse(expiryDate(date) + "T00:00:00Z") -
      Date.parse(expiryDate(today) + "T00:00:00Z")) /
      86400000,
  );
}
export type ExpiryStatus = "expired" | "soon" | "ok" | "unknown";
export function expiryStatus(date: string, today: string): ExpiryStatus {
  const days = expiryDays(date, today);
  return days === null
    ? "unknown"
    : days < 0
      ? "expired"
      : days <= 7
        ? "soon"
        : "ok";
}
export function expiryLabel(date: string, today: string) {
  const days = expiryDays(date, today);
  return days === null
    ? "Sana kiritilmagan"
    : days < 0
      ? "Muddati o‘tgan"
      : days === 0
        ? "Bugun tugaydi"
        : days <= 7
          ? days + " kun qoldi"
          : "Yaroqli";
}
