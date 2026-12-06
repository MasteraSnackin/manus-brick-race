CREATE TABLE `brick_sets` (
	`id` varchar(24) NOT NULL,
	`title` varchar(120) NOT NULL,
	`sourceType` varchar(16) NOT NULL,
	`prompt` text,
	`description` text NOT NULL,
	`data` json NOT NULL,
	`thumbnail` mediumtext,
	`accent` varchar(24) NOT NULL,
	`ownerTokenHash` varchar(64),
	`ownerName` varchar(60),
	`isDemo` boolean NOT NULL DEFAULT false,
	`status` varchar(16) NOT NULL DEFAULT 'draft',
	`revisionCount` int NOT NULL DEFAULT 0,
	`chat` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `brick_sets_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `room_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`roomId` varchar(24) NOT NULL,
	`playerId` varchar(64) NOT NULL,
	`name` varchar(60) NOT NULL,
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `room_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_room_members_player` UNIQUE(`roomId`,`playerId`)
);
--> statement-breakpoint
CREATE TABLE `rooms` (
	`id` varchar(24) NOT NULL,
	`code` varchar(8) NOT NULL,
	`setId` varchar(24) NOT NULL,
	`name` varchar(80) NOT NULL,
	`creatorPlayerId` varchar(64) NOT NULL,
	`creatorName` varchar(60) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `rooms_id` PRIMARY KEY(`id`),
	CONSTRAINT `uq_rooms_code` UNIQUE(`code`)
);
--> statement-breakpoint
CREATE TABLE `runs` (
	`id` varchar(24) NOT NULL,
	`setId` varchar(24) NOT NULL,
	`roomId` varchar(24),
	`playerId` varchar(64) NOT NULL,
	`playerName` varchar(60) NOT NULL,
	`timeMs` int NOT NULL,
	`misses` int NOT NULL,
	`stars` int NOT NULL,
	`mode` varchar(12) NOT NULL,
	`events` json NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `runs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `idx_brick_sets_status` ON `brick_sets` (`status`);--> statement-breakpoint
CREATE INDEX `idx_rooms_set` ON `rooms` (`setId`);--> statement-breakpoint
CREATE INDEX `idx_runs_room` ON `runs` (`roomId`);--> statement-breakpoint
CREATE INDEX `idx_runs_set_player` ON `runs` (`setId`,`playerId`);