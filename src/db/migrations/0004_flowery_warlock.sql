CREATE TABLE `workout_cycles` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`workouts` text DEFAULT '[]' NOT NULL,
	`active` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `cycle_id` text;--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `cycle_title` text;--> statement-breakpoint
ALTER TABLE `books` DROP COLUMN `total_pages`;