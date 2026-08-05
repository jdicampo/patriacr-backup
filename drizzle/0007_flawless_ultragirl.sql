CREATE TABLE `socialPosts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`articleId` int NOT NULL,
	`network` enum('facebook','instagram') NOT NULL,
	`status` enum('pending','posted','failed','skipped') NOT NULL DEFAULT 'pending',
	`phase` enum('backlog','daily','manual') NOT NULL DEFAULT 'daily',
	`hookText` text,
	`linkUrl` text,
	`imageUrl` text,
	`remotePostId` varchar(120),
	`remoteCommentId` varchar(120),
	`commentPosted` boolean NOT NULL DEFAULT false,
	`error` text,
	`attempts` int NOT NULL DEFAULT 0,
	`postedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `socialPosts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `social_posts_article_network_idx` ON `socialPosts` (`articleId`,`network`);--> statement-breakpoint
CREATE INDEX `social_posts_network_status_idx` ON `socialPosts` (`network`,`status`);--> statement-breakpoint
CREATE INDEX `social_posts_posted_at_idx` ON `socialPosts` (`postedAt`);