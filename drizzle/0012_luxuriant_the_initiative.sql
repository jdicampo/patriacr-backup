ALTER TABLE `articles` ADD COLUMN IF NOT EXISTS `imageHeroUrl` text;--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN IF NOT EXISTS `imageCardUrl` text;--> statement-breakpoint
ALTER TABLE `articles` ADD COLUMN IF NOT EXISTS `imageMobileUrl` text;
