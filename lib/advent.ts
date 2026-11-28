export type Person = { id: string; name: string; role: "owner" | "member" };
export type Calendar = { id: string; groupId: string; year: number; name: string; ownerId: string };
export type Entry = { id: string; day: number; authorId: string; isMine: boolean; opened: boolean; available: boolean; title?: string; description?: string; image?: string };
export type Invitation = { id: string; email: string; expiresAt: number; used: boolean; revoked: boolean };
export type State = { user: { id: string; name: string; email: string }; calendars: Calendar[]; calendar: Calendar | null; members: Person[]; entries: Entry[]; invitations: Invitation[]; serverNow: number };
export type PhotoComment = { id: string; userId: string; name: string; body: string; createdAt: number };
export type Reactions = { liked: boolean; heartCount: number; comments: PhotoComment[]; nextCursor: string | null };
export function releaseAt(year: number, day: number) { return Date.UTC(year, 11, day) - 9 * 60 * 60 * 1000; }
export function dateLabel(day: number) { return `12月${day}日`; }
export function isReleased(year: number, day: number, now = Date.now()) { return now >= releaseAt(year, day); }
export function canReadEntry(isAuthor: boolean, hasOpened: boolean, year: number, day: number, now = Date.now()) { return isAuthor || (hasOpened && isReleased(year, day, now)); }
export function normalizeEmail(value: string) { return value.trim().toLowerCase(); }
export async function tokenHash(token: string) { const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)); return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join(""); }
export function newToken() { return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join(""); }
