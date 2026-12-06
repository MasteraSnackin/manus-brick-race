import {
  boolean,
  index,
  int,
  json,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import type {
  BrickColor,
  BrickSetData,
  ChatMessage,
  RunEvent,
} from "../shared/brick";

/**
 * Core user table backing the supplied auth flow. Brick Race itself is
 * friends-only and uses per-set creator keys + room invite codes; the OAuth
 * user table remains available for a future account system.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const brickSets = mysqlTable(
  "brick_sets",
  {
    id: varchar("id", { length: 24 }).primaryKey(),
    title: varchar("title", { length: 120 }).notNull(),
    sourceType: varchar("sourceType", { length: 16 }).notNull(),
    prompt: text("prompt"),
    description: text("description").notNull(),
    data: json("data").$type<BrickSetData>().notNull(),
    thumbnail: mediumtext("thumbnail"),
    accent: varchar("accent", { length: 24 }).notNull(),
    ownerTokenHash: varchar("ownerTokenHash", { length: 64 }),
    ownerName: varchar("ownerName", { length: 60 }),
    isDemo: boolean("isDemo").default(false).notNull(),
    status: varchar("status", { length: 16 }).default("draft").notNull(),
    revisionCount: int("revisionCount").default(0).notNull(),
    chat: json("chat").$type<ChatMessage[]>().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("idx_brick_sets_status").on(table.status)]
);

export const rooms = mysqlTable(
  "rooms",
  {
    id: varchar("id", { length: 24 }).primaryKey(),
    code: varchar("code", { length: 8 }).notNull(),
    setId: varchar("setId", { length: 24 }).notNull(),
    name: varchar("name", { length: 80 }).notNull(),
    creatorPlayerId: varchar("creatorPlayerId", { length: 64 }).notNull(),
    creatorName: varchar("creatorName", { length: 60 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_rooms_code").on(table.code),
    index("idx_rooms_set").on(table.setId),
  ]
);

export const roomMembers = mysqlTable(
  "room_members",
  {
    id: int("id").autoincrement().primaryKey(),
    roomId: varchar("roomId", { length: 24 }).notNull(),
    playerId: varchar("playerId", { length: 64 }).notNull(),
    name: varchar("name", { length: 60 }).notNull(),
    joinedAt: timestamp("joinedAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("uq_room_members_player").on(table.roomId, table.playerId),
  ]
);

export const runs = mysqlTable(
  "runs",
  {
    id: varchar("id", { length: 24 }).primaryKey(),
    setId: varchar("setId", { length: 24 }).notNull(),
    roomId: varchar("roomId", { length: 24 }),
    playerId: varchar("playerId", { length: 64 }).notNull(),
    playerName: varchar("playerName", { length: 60 }).notNull(),
    timeMs: int("timeMs").notNull(),
    misses: int("misses").notNull(),
    stars: int("stars").notNull(),
    mode: varchar("mode", { length: 12 }).notNull(),
    events: json("events").$type<RunEvent[]>().notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("idx_runs_room").on(table.roomId),
    index("idx_runs_set_player").on(table.setId, table.playerId),
  ]
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type BrickSetRow = typeof brickSets.$inferSelect;
export type BrickColorValue = BrickColor;
