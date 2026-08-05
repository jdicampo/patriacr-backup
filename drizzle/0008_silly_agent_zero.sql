DROP INDEX `social_posts_article_network_idx` ON `socialPosts`;--> statement-breakpoint
ALTER TABLE `socialPosts` ADD CONSTRAINT `social_posts_article_network_unique` UNIQUE(`articleId`,`network`);