import { env } from "cloudflare:workers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { canReadEntry, isReleased, normalizeEmail } from "./advent";
export class HttpError extends Error { constructor(public status: number, message: string) { super(message); } }
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
export function db() { if (!env.DB) throw new Error("Database unavailable"); return env.DB; }
export function bucket() { if (!env.BUCKET) throw new Error("Photo storage unavailable"); return env.BUCKET; }
export const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie, X-Advent-Time-Zone", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
export function json(data: unknown, status = 200) { return Response.json(data, { status, headers: privateHeaders }); }
export function validateOrigin(request: Request) { const origin = request.headers.get("origin"); if (!origin || origin !== new URL(request.url).origin || request.headers.get("sec-fetch-site") === "cross-site") fail(403, "この操作を行うページを開き直してください。"); }
export async function user() {
  const u = await getChatGPTUser();
  if (!u) return fail(401, "ChatGPTアカウントでログインしてください。");
  await db().prepare("INSERT INTO people (id,email,name) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name").bind(u.userId, normalizeEmail(u.email), u.fullName || u.email.split("@")[0]).run();
  return { id: u.userId, email: normalizeEmail(u.email), name: u.fullName || u.email.split("@")[0] };
}
export function field(value: unknown, name: string, max: number) { if (typeof value !== "string" || !value.trim() || value.trim().length > max) return fail(400, `${name}を${max}文字以内で入力してください。`); return value.trim(); }
export type CalRow = { id: string; groupId: string; year: number; name: string; customName: string | null; ownerId: string };
export const CALENDAR_SELECT = "SELECT c.id,c.group_id AS groupId,c.year,g.owner_id AS ownerId,c.custom_name AS customName,coalesce(nullif(c.custom_name,''),(SELECT group_concat(label,'と') FROM (SELECT coalesce(nullif(mn.nickname,''),pn.name) AS label FROM members mn JOIN people pn ON pn.id=mn.user_id WHERE mn.group_id=g.id ORDER BY mn.joined_at,mn.user_id)) || 'のアドベントカレンダー' || c.year) AS name FROM calendars c JOIN groups g ON g.id=c.group_id";
export async function calendar(id: string, userId: string) {
  const row = await db().prepare(`${CALENDAR_SELECT} JOIN members m ON m.group_id=g.id WHERE c.id=? AND m.user_id=?`).bind(id, userId).first<CalRow>();
  if (!row) return fail(404, "カレンダーが見つからないか、参加権限がありません。");
  return row;
}
export async function owner(groupId: string, userId: string) { const row = await db().prepare("SELECT id FROM groups WHERE id=? AND owner_id=?").bind(groupId, userId).first(); if (!row) fail(403, "主催者のみが操作できます。"); }
export type EntryRow = { id: string; calendarId: string; authorId: string; day: number; title: string; description: string; objectKey: string; mime: string; drawing: string; recipientDrawing: string; updatedAt: number; year: number; opened: number; partnerOpened?: number; feedbackVersion: number; feedbackSeenVersion: number };
export async function entry(id: string, userId: string) {
  const row = await db().prepare("SELECT e.id,e.calendar_id AS calendarId,e.author_id AS authorId,e.day,e.title,e.description,e.object_key AS objectKey,e.mime,e.drawing,e.recipient_drawing AS recipientDrawing,e.updated_at AS updatedAt,e.feedback_version AS feedbackVersion,e.feedback_seen_version AS feedbackSeenVersion,c.year,EXISTS (SELECT 1 FROM openings po JOIN members pm ON pm.user_id=po.user_id AND pm.group_id=c.group_id WHERE po.entry_id=e.id AND po.user_id<>e.author_id) AS partnerOpened,CASE WHEN o.user_id IS NULL THEN 0 ELSE 1 END AS opened FROM entries e JOIN calendars c ON c.id=e.calendar_id JOIN members m ON m.group_id=c.group_id AND m.user_id=? LEFT JOIN openings o ON o.entry_id=e.id AND o.user_id=? WHERE e.id=?").bind(userId, userId, id).first<EntryRow>();
  if (!row) return fail(404, "思い出が見つからないか、閲覧権限がありません。"); return row;
}
export const photoVersion=(objectKey:string)=>objectKey.split("/").at(-1)!;
export function visibleEntry(e: EntryRow, userId: string, now: number, timeZone: string) {
  const mine = e.authorId === userId, visible = canReadEntry(mine, !!e.opened);
  return { id: e.id, day: e.day, authorId: e.authorId, isMine: mine, opened: !!e.opened, available: isReleased(e.year, e.day, now, timeZone), ...(mine?{partnerOpened:!!e.partnerOpened}:{}), ...(visible ? { title: e.title, description: e.description, drawing: JSON.parse(e.drawing), recipientDrawing: JSON.parse(e.recipientDrawing), photoVersion:photoVersion(e.objectKey), image: `/api/photos/${e.id}?v=${e.updatedAt}` } : {}) };
}
