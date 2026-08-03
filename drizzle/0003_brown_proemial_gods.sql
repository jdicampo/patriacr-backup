ALTER TABLE `articles` ADD `numeroNota` int;--> statement-breakpoint
CREATE INDEX `articles_numero_nota_idx` ON `articles` (`numeroNota`);