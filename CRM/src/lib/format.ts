// Общие функции форматирования и денежной арифметики (без обращения к БД, безопасно для клиента).
// Деньги — целые копейки, проценты — базисные пункты (1500 = 15 %).

export const DEFAULT_TZ = "Europe/Moscow";

const nf = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });

export function rub(kop: number): string {
  const sign = kop < 0 ? "−" : "";
  const abs = Math.abs(kop);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${sign}${nf.format(whole)}${frac ? "," + String(frac).padStart(2, "0") : ""} ₽`;
}

/** "1 500,50" -> 150050; null при некорректном вводе */
export function parseRub(input: string): number | null {
  const s = input.replace(/[\s ₽]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [w, f = ""] = s.split(".");
  return Number(w) * 100 + Number(f.padEnd(2, "0"));
}

export function kopToInput(kop: number): string {
  const whole = Math.floor(kop / 100);
  const frac = kop % 100;
  return frac ? `${whole},${String(frac).padStart(2, "0")}` : String(whole);
}

/** "12,5" -> 1250 б.п.; null при некорректном вводе или значении вне 0..100 */
export function parsePercent(input: string): number | null {
  const s = input.replace(/[\s%]/g, "").replace(",", ".");
  if (s === "") return 0;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp >= 0 && bp <= 10000 ? bp : null;
}

export function bpToInput(bp: number): string {
  return bp % 100 === 0 ? String(bp / 100) : (bp / 100).toFixed(2).replace(".", ",");
}

export function percentLabel(bp: number): string {
  return `${bpToInput(bp)} %`;
}

/** Сумма × ставка, округление до копейки (целочисленно) */
export function applyBp(amountKop: number, bp: number): number {
  return Math.round((amountKop * bp) / 10000);
}

// Латинские буквы, похожие на кириллические, которые допускаются на номерах РФ (A B E K M H O P C T Y X)
const LATIN_TO_CYR: Record<string, string> = { A: "А", B: "В", E: "Е", K: "К", M: "М", H: "Н", O: "О", P: "Р", C: "С", T: "Т", Y: "У", X: "Х" };

/** Приводит номер к единому виду: заглавные, без пробелов, латинские двойники — кириллицей */
export function normalizePlate(raw: string): string {
  return raw.toUpperCase().replace(/[\s-]/g, "").replace(/[ABEKMHOPCTYX]/g, (c) => LATIN_TO_CYR[c]);
}

export function formatDateTime(iso: string | null | undefined, tz = DEFAULT_TZ): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export function formatTime(iso: string | null | undefined, tz = DEFAULT_TZ): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("ru-RU", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

export function formatDate(iso: string | null | undefined, tz = DEFAULT_TZ): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("ru-RU", { timeZone: tz, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));
}

export function formatLongDate(d: Date, tz = DEFAULT_TZ): string {
  return new Intl.DateTimeFormat("ru-RU", { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(d);
}

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} мин`;
  const h = Math.floor(m / 60);
  return `${h} ч ${String(m % 60).padStart(2, "0")} мин`;
}

/** Календарная дата YYYY-MM-DD в заданном часовом поясе */
export function localDate(d: Date | string, tz = DEFAULT_TZ): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
  return p;
}

function tzOffsetMs(at: number, tz: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(new Date(at));
  const v: Record<string, number> = {};
  for (const p of parts) if (p.type !== "literal") v[p.type] = Number(p.value);
  return Date.UTC(v.year, v.month - 1, v.day, v.hour, v.minute, v.second) - Math.floor(at / 1000) * 1000;
}

/** Начало календарных суток (YYYY-MM-DD) в часовом поясе, в виде UTC ISO */
export function dayStartUtc(date: string, tz = DEFAULT_TZ): string {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d);
  let ts = guess - tzOffsetMs(guess, tz);
  ts = guess - tzOffsetMs(ts, tz);
  return new Date(ts).toISOString();
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("ru-RU", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export const ROLE_LABEL = { owner: "Владелец", admin: "Администратор", worker: "Мойщик" } as const;
export const ORDER_STATUS_LABEL = {
  waiting: "Ожидает", in_progress: "В работе", done: "Завершён", cancelled: "Отменён",
} as const;
export const PHOTO_CATEGORY_LABEL = { intake: "При приёме", after: "После выполнения", extra: "Дополнительно" } as const;
export type OrderStatus = keyof typeof ORDER_STATUS_LABEL;
export type Role = keyof typeof ROLE_LABEL;
export type PhotoCategory = keyof typeof PHOTO_CATEGORY_LABEL;
export const EXPENSE_CATEGORIES = ["Химия и расходники", "Аренда", "Налоги", "Коммунальные услуги", "Оборудование и ремонт", "Реклама", "Прочее"];
