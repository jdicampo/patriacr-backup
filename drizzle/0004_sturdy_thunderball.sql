ALTER TABLE `articles` ADD `factChecked` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `articles` ADD `factCheckScore` int;--> statement-breakpoint
ALTER TABLE `articles` ADD `factCheckNote` text;