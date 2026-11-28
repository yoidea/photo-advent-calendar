import { sqliteTable, text, integer, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
export const people = sqliteTable("people", { id: text("id").primaryKey(), email: text("email").notNull(), name: text("name").notNull() });
export const groups = sqliteTable("groups", { id: text("id").primaryKey(), name: text("name").notNull(), ownerId: text("owner_id").notNull().references(() => people.id), createdAt: integer("created_at").notNull() });
export const members = sqliteTable("members", { groupId: text("group_id").notNull().references(() => groups.id), userId: text("user_id").notNull().references(() => people.id), joinedAt: integer("joined_at").notNull(), nickname: text("nickname") }, t => [primaryKey({ columns: [t.groupId, t.userId] })]);
export const calendars = sqliteTable("calendars", { id: text("id").primaryKey(), groupId: text("group_id").notNull().references(() => groups.id), year: integer("year").notNull(), customName: text("custom_name") }, t => [uniqueIndex("group_year").on(t.groupId, t.year)]);
export const entries = sqliteTable("entries", { id: text("id").primaryKey(), calendarId: text("calendar_id").notNull().references(() => calendars.id), authorId: text("author_id").notNull().references(() => people.id), day: integer("day").notNull(), title: text("title").notNull(), description: text("description").notNull().default(""), objectKey: text("object_key").notNull(), mime: text("mime").notNull(), drawing: text("drawing").notNull().default("null"), recipientDrawing: text("recipient_drawing").notNull().default("null"), updatedAt: integer("updated_at").notNull(), feedbackVersion: integer("feedback_version").notNull().default(0), feedbackSeenVersion: integer("feedback_seen_version").notNull().default(-1) }, t => [uniqueIndex("author_day").on(t.calendarId, t.authorId, t.day)]);
export const openings = sqliteTable("openings", { entryId: text("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }), userId: text("user_id").notNull().references(() => people.id), openedAt: integer("opened_at").notNull() }, t => [primaryKey({ columns: [t.entryId, t.userId] })]);
export const invitations = sqliteTable("invitations", { id: text("id").primaryKey(), groupId: text("group_id").notNull().references(() => groups.id), email: text("email").notNull(), tokenHash: text("token_hash").notNull().unique(), expiresAt: integer("expires_at").notNull(), createdAt: integer("created_at").notNull(), usedBy: text("used_by"), revoked: integer("revoked").notNull().default(0) });
export const hearts = sqliteTable("hearts", { entryId: text("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }), userId: text("user_id").notNull().references(() => people.id), createdAt: integer("created_at").notNull() }, t => [primaryKey({ columns: [t.entryId, t.userId] })]);
export const comments = sqliteTable("comments", { id: text("id").primaryKey(), entryId: text("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }), userId: text("user_id").notNull().references(() => people.id), body: text("body").notNull(), createdAt: integer("created_at").notNull() });
export const photoReactions = sqliteTable("photo_reactions", {
  entryId: text("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => people.id),
  kind: text("kind").notNull(),
  createdAt: integer("created_at").notNull(),
}, t => [primaryKey({ columns: [t.entryId, t.userId, t.kind] })]);
export const photoComments = sqliteTable("photo_comments", {
  id: text("id").notNull().unique(),
  entryId: text("entry_id").notNull().references(() => entries.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => people.id),
  body: text("body").notNull(),
  createdAt: integer("created_at").notNull(),
}, t => [primaryKey({ columns: [t.entryId, t.userId] })]);
export const calendarDeletionJobs = sqliteTable("calendar_deletion_jobs", {
  calendarId: text("calendar_id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => people.id),
  createdAt: integer("created_at").notNull(),
});
