CREATE TABLE `languages` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`native_name` text NOT NULL,
	`current_level` integer DEFAULT 1 NOT NULL,
	`created_at` text NOT NULL
);
