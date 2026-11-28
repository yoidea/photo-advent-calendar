ALTER TABLE `entries` ADD `feedback_version` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `entries` ADD `feedback_seen_version` integer DEFAULT -1 NOT NULL;