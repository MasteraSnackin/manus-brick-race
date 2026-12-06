import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { brickSets, roomMembers, rooms, runs } from "../drizzle/schema";
import type {
  BrickColor,
  BrickSetData,
  ChatMessage,
  RunEvent,
} from "../shared/brick";
import { getDb } from "./db";
import {
  BrickStore,
  MemberRow,
  parseJsonColumn,
  RoomRow,
  RunMode,
  RunRow,
  SetRow,
  SetSourceType,
  SetStatus,
} from "./store";

type Db = NonNullable<Awaited<ReturnType<typeof getDb>>>;

function toSetRow(row: typeof brickSets.$inferSelect): SetRow {
  return {
    id: row.id,
    title: row.title,
    sourceType: row.sourceType as SetSourceType,
    prompt: row.prompt,
    description: row.description,
    data: parseJsonColumn<BrickSetData>(row.data, {
      grid: { w: 0, d: 0, h: 0 },
      baseplate: null,
      bricks: [],
      steps: [],
      parts: [],
    }),
    thumbnail: row.thumbnail,
    accent: row.accent as BrickColor,
    ownerTokenHash: row.ownerTokenHash,
    ownerName: row.ownerName,
    isDemo: Boolean(row.isDemo),
    status: row.status as SetStatus,
    revisionCount: row.revisionCount,
    chat: parseJsonColumn<ChatMessage[]>(row.chat, []),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function toRoomRow(row: typeof rooms.$inferSelect): RoomRow {
  return {
    id: row.id,
    code: row.code,
    setId: row.setId,
    name: row.name,
    creatorPlayerId: row.creatorPlayerId,
    creatorName: row.creatorName,
    createdAt: row.createdAt,
  };
}

function toMemberRow(row: typeof roomMembers.$inferSelect): MemberRow {
  return {
    id: row.id,
    roomId: row.roomId,
    playerId: row.playerId,
    name: row.name,
    joinedAt: row.joinedAt,
  };
}

function toRunRow(row: typeof runs.$inferSelect): RunRow {
  return {
    id: row.id,
    setId: row.setId,
    roomId: row.roomId,
    playerId: row.playerId,
    playerName: row.playerName,
    timeMs: row.timeMs,
    misses: row.misses,
    stars: row.stars,
    mode: row.mode as RunMode,
    events: parseJsonColumn<RunEvent[]>(row.events, []),
    createdAt: row.createdAt,
  };
}

export class DrizzleStore implements BrickStore {
  constructor(private readonly db: Db) {}

  async init(): Promise<void> {
    // Tables are created by the committed migration; nothing to do at runtime.
  }

  async createSet(row: SetRow): Promise<void> {
    await this.db.insert(brickSets).values({
      id: row.id,
      title: row.title,
      sourceType: row.sourceType,
      prompt: row.prompt,
      description: row.description,
      data: row.data,
      thumbnail: row.thumbnail,
      accent: row.accent,
      ownerTokenHash: row.ownerTokenHash,
      ownerName: row.ownerName,
      isDemo: row.isDemo,
      status: row.status,
      revisionCount: row.revisionCount,
      chat: row.chat,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  async getSet(id: string): Promise<SetRow | null> {
    const [row] = await this.db
      .select()
      .from(brickSets)
      .where(eq(brickSets.id, id))
      .limit(1);
    return row ? toSetRow(row) : null;
  }

  async getSets(ids: string[]): Promise<SetRow[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(brickSets)
      .where(inArray(brickSets.id, ids));
    return rows.map(toSetRow);
  }

  async updateSet(id: string, patch: Partial<SetRow>): Promise<void> {
    const values: Record<string, unknown> = {};
    for (const key of [
      "title",
      "description",
      "data",
      "thumbnail",
      "accent",
      "isDemo",
      "status",
      "revisionCount",
      "chat",
    ] as const) {
      if (patch[key] !== undefined) values[key] = patch[key];
    }
    values.updatedAt = patch.updatedAt ?? new Date();
    await this.db.update(brickSets).set(values).where(eq(brickSets.id, id));
  }

  async createRoom(row: RoomRow): Promise<void> {
    await this.db.insert(rooms).values({
      id: row.id,
      code: row.code,
      setId: row.setId,
      name: row.name,
      creatorPlayerId: row.creatorPlayerId,
      creatorName: row.creatorName,
      createdAt: row.createdAt,
    });
  }

  async getRoomByCode(code: string): Promise<RoomRow | null> {
    const [row] = await this.db
      .select()
      .from(rooms)
      .where(eq(rooms.code, code.toUpperCase()))
      .limit(1);
    return row ? toRoomRow(row) : null;
  }

  async getRoomsBySet(setId: string): Promise<RoomRow[]> {
    const rows = await this.db
      .select()
      .from(rooms)
      .where(eq(rooms.setId, setId))
      .orderBy(desc(rooms.createdAt));
    return rows.map(toRoomRow);
  }

  async upsertMember(
    roomId: string,
    playerId: string,
    name: string
  ): Promise<MemberRow> {
    await this.db
      .insert(roomMembers)
      .values({ roomId, playerId, name })
      .onDuplicateKeyUpdate({ set: { name } });
    const [row] = await this.db
      .select()
      .from(roomMembers)
      .where(
        and(eq(roomMembers.roomId, roomId), eq(roomMembers.playerId, playerId))
      )
      .limit(1);
    if (!row) throw new Error("Failed to upsert room member");
    return toMemberRow(row);
  }

  async getMembers(roomId: string): Promise<MemberRow[]> {
    const rows = await this.db
      .select()
      .from(roomMembers)
      .where(eq(roomMembers.roomId, roomId))
      .orderBy(asc(roomMembers.joinedAt));
    return rows.map(toMemberRow);
  }

  async createRun(row: RunRow): Promise<void> {
    await this.db.insert(runs).values({
      id: row.id,
      setId: row.setId,
      roomId: row.roomId,
      playerId: row.playerId,
      playerName: row.playerName,
      timeMs: row.timeMs,
      misses: row.misses,
      stars: row.stars,
      mode: row.mode,
      events: row.events,
      createdAt: row.createdAt,
    });
  }

  async getRun(id: string): Promise<RunRow | null> {
    const [row] = await this.db
      .select()
      .from(runs)
      .where(eq(runs.id, id))
      .limit(1);
    return row ? toRunRow(row) : null;
  }

  async getRunsByRoom(roomId: string): Promise<RunRow[]> {
    const rows = await this.db
      .select()
      .from(runs)
      .where(eq(runs.roomId, roomId))
      .orderBy(asc(runs.createdAt));
    return rows.map(toRunRow);
  }

  async getRunsBySet(setId: string): Promise<RunRow[]> {
    const rows = await this.db
      .select()
      .from(runs)
      .where(eq(runs.setId, setId));
    return rows.map(toRunRow);
  }

  async getRunsBySetAndPlayer(
    setId: string,
    playerId: string
  ): Promise<RunRow[]> {
    const rows = await this.db
      .select()
      .from(runs)
      .where(and(eq(runs.setId, setId), eq(runs.playerId, playerId)));
    return rows.map(toRunRow);
  }

  async countRunsByRoom(roomId: string): Promise<number> {
    const [row] = await this.db
      .select({ count: sql<number>`count(*)` })
      .from(runs)
      .where(eq(runs.roomId, roomId));
    return Number(row?.count ?? 0);
  }
}
