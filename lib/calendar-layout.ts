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
const lunarMonthLabel = (lunar: ReturnType<typeof 旧暦計算>) => `${lunar.閏 ? "閏" : ""}${lunar.月}月`;
const isLunarDisplay = (display: CalendarDisplay) => display.view === "calendar" && display.scheme === "rokuyo";
export function calendarDayNumber(year: number, display: CalendarDisplay, day: number) {
  return isLunarDisplay(display) ? 旧暦計算([year,12,day]).日 : day;
}
export function calendarDayLabel(year: number, display: CalendarDisplay, day: number) {
  if (!isLunarDisplay(display)) return `12月${day}日`;
  const lunar = 旧暦計算([year,12,day]);
  return `旧暦${lunarMonthLabel(lunar)}${lunar.日}日（12月${day}日）`;
}
export function calendarMonthLabel(year: number, display: CalendarDisplay) {
  if (!isLunarDisplay(display)) return "12月";
  const first = lunarMonthLabel(旧暦計算([year,12,1]));
  const last = lunarMonthLabel(旧暦計算([year,12,24]));
  return `旧暦${first === last ? first : `${first}・${last}`}`;
}
export type LunarMonthChange = { monthLabel: string; description: string };
export function calendarPlacement(year: number, display: CalendarDisplay, days: readonly number[]) {
  if (display.view !== "calendar") return { columns: 0, headings: [] as readonly string[], cells: [...days] as (number | null)[], monthChanges: {} as Record<number,LunarMonthChange> };
  const six = display.scheme === "rokuyo", columns = six ? 6 : 7;
  const headings = six ? ROKUYO : display.scheme === "monday" ? ["月", "火", "水", "木", "金", "土", "日"] : ["日", "月", "火", "水", "木", "金", "土"];
  const cells: (number | null)[] = [];
  const monthChanges: Record<number,LunarMonthChange> = {};
  let previous = -1;
  let previousLunar: ReturnType<typeof 旧暦計算> | undefined;
  for (const day of days) {
    const lunar = six ? 旧暦計算([year,12,day]) : undefined;
    const column = lunar ? (lunar.月 + lunar.日 + 4) % 6 : (new Date(Date.UTC(year, 11, day)).getUTCDay() + (display.scheme === "monday" ? 6 : 0)) % 7;
    let position = six ? Math.floor((previous + 1) / columns) * columns + column : (new Date(Date.UTC(year, 11, 1)).getUTCDay() + (display.scheme === "monday" ? 6 : 0)) % 7 + day - 1;
    if (six && position <= previous) position += columns;
    const monthChanged = lunar && previousLunar && (lunar.月 !== previousLunar.月 || lunar.閏 !== previousLunar.閏 || lunar.年 !== previousLunar.年);
    // A leap month can keep the six-day cycle continuous; reserve space for its month card too.
    if (monthChanged && position === previous + 1) position += columns;
    if (monthChanged && lunar && previousLunar) {
      const monthLabel = lunarMonthLabel(lunar);
      const from = lunarMonthLabel(previousLunar);
      monthChanges[position - 1] = { monthLabel, description: `旧暦${from}から旧暦${monthLabel}への月替わり` };
    }
    previousLunar = lunar;
    while (cells.length < position) cells.push(null);
    cells.push(day); previous = position;
  }
  while (cells.length % columns) cells.push(null);
  return { columns, headings, cells, monthChanges };
}
