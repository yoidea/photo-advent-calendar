import { 旧暦計算 } from "himekuri/旧暦.js";

export type CalendarScheme = "sunday" | "monday" | "rokuyo";
export type CalendarDisplay = { view: "calendar" | "adaptive" | "adaptive-small"; scheme: CalendarScheme };
export const DEFAULT_DISPLAY: CalendarDisplay = { view: "calendar", scheme: "sunday" };
export const ROKUYO = ["先勝", "友引", "先負", "仏滅", "大安", "赤口"] as const;
export const DISPLAY_SCHEMES = [
  { value: "sunday", label: "日曜始まり（7列）" },
  { value: "monday", label: "月曜始まり（7列）" },
  { value: "rokuyo", label: "六曜（6列）" },
] as const;
export function parseDisplay(value: unknown): CalendarDisplay {
  if (!value || typeof value !== "object") return { ...DEFAULT_DISPLAY };
  const p = value as Partial<CalendarDisplay>;
  return { view: p.view === "adaptive" || p.view === "adaptive-small" ? p.view : "calendar", scheme: DISPLAY_SCHEMES.some(s => s.value === p.scheme) ? p.scheme! : "sunday" };
}
export function rokuyoColumn(year: number, day: number) {
  const lunar = 旧暦計算([year, 12, day]);
  return (lunar.月 + lunar.日 + 4) % 6;
}
export function calendarPlacement(year: number, display: CalendarDisplay, days: readonly number[]) {
  if (display.view !== "calendar") return { columns: 0, headings: [] as readonly string[], cells: [...days] as (number | null)[] };
  const six = display.scheme === "rokuyo", columns = six ? 6 : 7;
  const headings = six ? ROKUYO : display.scheme === "monday" ? ["月", "火", "水", "木", "金", "土", "日"] : ["日", "月", "火", "水", "木", "金", "土"];
  const cells: (number | null)[] = [];
  let previous = -1;
  for (const day of days) {
    const column = six ? rokuyoColumn(year, day) : (new Date(Date.UTC(year, 11, day)).getUTCDay() + (display.scheme === "monday" ? 6 : 0)) % 7;
    let position = six ? Math.floor((previous + 1) / columns) * columns + column : (new Date(Date.UTC(year, 11, 1)).getUTCDay() + (display.scheme === "monday" ? 6 : 0)) % 7 + day - 1;
    if (six && position <= previous) position += columns;
    while (cells.length < position) cells.push(null);
    cells.push(day); previous = position;
  }
  while (cells.length % columns) cells.push(null);
  return { columns, headings, cells };
}
