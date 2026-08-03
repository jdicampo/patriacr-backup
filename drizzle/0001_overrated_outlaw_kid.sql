CREATE TABLE `articles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(220) NOT NULL,
	`title` varchar(300) NOT NULL,
	`description` text NOT NULL,
	`body` text NOT NULL,
	`imageUrl` text,
	`imagePrompt` text,
	`section` enum('sucesos','nacionales','deportes','internacionales','tecnologia','politica','entretenimiento','negocios') NOT NULL,
	`rating` int NOT NULL DEFAULT 3,
	`status` enum('pending','published','rejected') NOT NULL DEFAULT 'pending',
	`origin` enum('auto','manual') NOT NULL DEFAULT 'manual',
	`author` varchar(120) DEFAULT 'Redaccion PatriaCR',
	`tags` varchar(300),
	`views` int NOT NULL DEFAULT 0,
	`featured` boolean NOT NULL DEFAULT false,
	`publishedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `articles_id` PRIMARY KEY(`id`),
	CONSTRAINT `articles_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `automationRuns` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slot` varchar(30) NOT NULL,
	`status` enum('running','success','partial','failed') NOT NULL DEFAULT 'running',
	`articlesCreated` int NOT NULL DEFAULT 0,
	`sectionsProcessed` int NOT NULL DEFAULT 0,
	`detail` text,
	`schedule_cron_task_uid` varchar(65),
	`startedAt` timestamp NOT NULL DEFAULT (now()),
	`finishedAt` timestamp,
	CONSTRAINT `automationRuns_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `contactMessages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`email` varchar(320) NOT NULL,
	`subject` varchar(240) NOT NULL,
	`message` text NOT NULL,
	`deliveredTo` varchar(320),
	`delivered` boolean NOT NULL DEFAULT false,
	`readAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `contactMessages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `siteConfig` (
	`id` int AUTO_INCREMENT NOT NULL,
	`configKey` varchar(100) NOT NULL,
	`configValue` text,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `siteConfig_id` PRIMARY KEY(`id`),
	CONSTRAINT `siteConfig_configKey_unique` UNIQUE(`configKey`)
);
--> statement-breakpoint
CREATE TABLE `subscribers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320) NOT NULL,
	`name` varchar(160),
	`source` varchar(60) NOT NULL DEFAULT 'popup',
	`status` enum('active','unsubscribed') NOT NULL DEFAULT 'active',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `subscribers_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscribers_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `articles_section_status_idx` ON `articles` (`section`,`status`);--> statement-breakpoint
CREATE INDEX `articles_status_rating_idx` ON `articles` (`status`,`rating`);