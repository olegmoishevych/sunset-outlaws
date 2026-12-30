CREATE TABLE `duels` (
	`id` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`room` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `duels_updated` ON `duels` (`updated_at`);