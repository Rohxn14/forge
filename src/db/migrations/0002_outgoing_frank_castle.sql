CREATE TABLE `workout_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`workout` text,
	`sport` text,
	`variant` text,
	`easy` integer DEFAULT false NOT NULL,
	`sets` text DEFAULT '{}' NOT NULL,
	`duration_min` integer,
	`notes` text DEFAULT '' NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	`completed_at` text,
	`event_id` text
);
