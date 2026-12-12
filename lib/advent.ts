import type { Drawing } from "./drawing";
import { DEFAULT_TIME_ZONE, startOfDay } from "./time-zone.ts";
export type Person = { id: string; name: string; role: "owner" | "member" };
export type Calendar = { id: string; groupId: string; year: number; name: string; customName: string | null; ownerId: string };
export type Entry = { id: string; day: number; authorId: string; isMine: boolean; opened: boolean; available: boolean; title?: string; description?: string; image?: string; drawing?: Drawing | null; recipientDrawing?: Drawing | null; photoVersion?: string; receivedReactions?: ReactionKind[]; partnerOpened?: boolean; unreadFeedback?: boolean; feedbackVersion?: number };
export type Invitation = { id: string; email: string; expiresAt: number; used: boolean; revoked: boolean };
export type State = { user: { id: string; name: string; email: string }; calendars: Calendar[]; calendar: Calendar | null; members: Person[]; entries: Entry[]; invitations: Invitation[]; serverNow: number; timeZone: string };
export type PhotoComment = { id: string; userId: string; name: string; body: string; createdAt: number };
export const REACTION_OPTIONS = [
  { kind: "heart", emoji: "❤️", label: "ハート" },
  { kind: "joy", emoji: "😊", label: "うれしい" },
  { kind: "laugh", emoji: "😂", label: "笑った" },
  { kind: "moved", emoji: "🥹", label: "感動" },
  { kind: "wow", emoji: "😮", label: "びっくり" },
  { kind: "love", emoji: "😍", label: "すてき" },
  { kind: "clap", emoji: "👏", label: "拍手" },
  { kind: "celebrate", emoji: "🎉", label: "お祝い" },
] as const;
export type ReactionKind = typeof REACTION_OPTIONS[number]["kind"];
export type Reactions = { liked: boolean; heartCount: number; counts: Record<ReactionKind, number>; selected: ReactionKind[]; comments: PhotoComment[]; nextCursor: string | null; feedbackVersion?: number; recipientDrawing?: Drawing | null };
export function releaseAt(year: number, day: number, timeZone = DEFAULT_TIME_ZONE) { return startOfDay(year, 12, day, timeZone); }
export function dateLabel(day: number) { return `12月${day}日`; }
export function isReleased(year: number, day: number, now = Date.now(), timeZone = DEFAULT_TIME_ZONE) { return now >= releaseAt(year, day, timeZone); }
export function canReadEntry(isAuthor: boolean, hasOpened: boolean) { return isAuthor || hasOpened; }
export function normalizeEmail(value: string) { return value.trim().toLowerCase(); }
export async function tokenHash(token: string) { const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)); return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join(""); }
export function newToken() { return Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join(""); }
