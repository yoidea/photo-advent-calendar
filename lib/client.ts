import { deviceTimeZone, TIME_ZONE_HEADER } from "./time-zone";

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const form = body instanceof FormData;
  const r = await fetch(`/api/${path}`, { method, cache: "no-store", headers: { [TIME_ZONE_HEADER]: deviceTimeZone(), ...(body && !form ? { "Content-Type": "application/json" } : {}) }, body: body ? form ? body as FormData : JSON.stringify(body) : undefined });
  const data = await r.json() as T & { error?: string };
  if (!r.ok) throw Object.assign(new Error(data.error || "通信に失敗しました。"), { status: r.status });
  return data;
}
