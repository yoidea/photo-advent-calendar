import { Temporal } from "@js-temporal/polyfill";

export const DEFAULT_TIME_ZONE = "UTC";
export const TIME_ZONE_HEADER = "X-Advent-Time-Zone";
const dayStarts = new Map<string,number>();

// Accept named IANA zones, not offsets or an arbitrary client timestamp.
export function normalizeTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 100 || !value || /^[+\-]/.test(value)) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    // Preserve aliases: the browser and Worker can have different ICU canonical names.
    return value;
  } catch { return null; }
}

export function deviceTimeZone(): string {
  try { return normalizeTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone) ?? DEFAULT_TIME_ZONE; }
  catch { return DEFAULT_TIME_ZONE; }
}

export function localYear(now: number, timeZone: string): number {
  return Temporal.Instant.fromEpochMilliseconds(Math.trunc(now)).toZonedDateTimeISO(timeZone).year;
}

export function startOfDay(year: number, month: number, day: number, timeZone: string): number {
  const key = `${timeZone}:${year}-${month}-${day}`;
  const cached = dayStarts.get(key);
  if (cached !== undefined) return cached;
  // Without plainTime, Temporal finds the first instant of the date, even when midnight is skipped.
  const instant = Temporal.PlainDate.from({year, month, day}, {overflow: "reject"}).toZonedDateTime(timeZone).epochMilliseconds;
  if (dayStarts.size >= 256) dayStarts.delete(dayStarts.keys().next().value!);
  dayStarts.set(key,instant);
  return instant;
}

export function localInputToEpoch(value: string, timeZone: string): number {
  return Temporal.PlainDateTime.from(value).toZonedDateTime(timeZone, {disambiguation: "compatible"}).epochMilliseconds;
}

export function epochToLocalInput(now: number, timeZone: string): string {
  return Temporal.Instant.fromEpochMilliseconds(Math.trunc(now)).toZonedDateTimeISO(timeZone).toPlainDateTime().toString({smallestUnit: "minute"});
}
