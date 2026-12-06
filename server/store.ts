import {
  BrickColor,
  BrickSetData,
  ChatMessage,
  RunEvent,
} from "../shared/brick";
import { getDb } from "./db";
import { DrizzleStore } from "./store-drizzle";
import { MemoryStore } from "./store-memory";

export type SetSourceType = "prompt" | "image" | "demo" | "remix";
export type SetStatus = "draft" | "locked";
export type RunMode = "race" | "journey";

export interface SetRow {
  id: string;
  title: string;
  sourceType: SetSourceType;
  prompt: string | null;
  description: string;
  data: BrickSetData;
  thumbnail: string | null;
  accent: BrickColor;
  ownerTokenHash: string | null;
  ownerName: string | null;
  isDemo: boolean;
  status: SetStatus;
  revisionCount: number;
  chat: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
}

export interface RoomRow {
  id: string;
  code: string;
  setId: string;
  name: string;
  creatorPlayerId: string;
  creatorName: string;
  createdAt: Date;
}

export interface MemberRow {
  id: number;
  roomId: string;
  playerId: string;
  name: string;
  joinedAt: Date;
}

export interface RunRow {
  id: string;
  setId: string;
  roomId: string | null;
  playerId: string;
  playerName: string;
  timeMs: number;
  misses: number;
  stars: number;
  mode: RunMode;
  events: RunEvent[];
  createdAt: Date;
}

export interface BrickStore {
  init(): Promise<void>;
  createSet(row: SetRow): Promise<void>;
  getSet(id: string): Promise<SetRow | null>;
  getSets(ids: string[]): Promise<SetRow[]>;
  updateSet(
    id: string,
    patch: Partial<
      Pick<
        SetRow,
        | "title"
        | "description"
        | "data"
        | "thumbnail"
        | "accent"
        | "isDemo"
        | "status"
        | "revisionCount"
        | "chat"
        | "updatedAt"
      >
    >
  ): Promise<void>;
  createRoom(row: RoomRow): Promise<void>;
  getRoomByCode(code: string): Promise<RoomRow | null>;
  getRoomsBySet(setId: string): Promise<RoomRow[]>;
  upsertMember(roomId: string, playerId: string, name: string): Promise<MemberRow>;
  getMembers(roomId: string): Promise<MemberRow[]>;
  createRun(row: RunRow): Promise<void>;
  getRun(id: string): Promise<RunRow | null>;
  getRunsByRoom(roomId: string): Promise<RunRow[]>;
  getRunsBySet(setId: string): Promise<RunRow[]>;
  getRunsBySetAndPlayer(setId: string, playerId: string): Promise<RunRow[]>;
  countRunsByRoom(roomId: string): Promise<number>;
}

let storePromise: Promise<BrickStore> | null = null;

export function getStore(): Promise<BrickStore> {
  if (!storePromise) {
    storePromise = createStore();
  }
  return storePromise;
}

async function createStore(): Promise<BrickStore> {
  if (process.env.STORE !== "memory") {
    const db = await getDb();
    if (db) {
      const store = new DrizzleStore(db);
      await store.init();
      return store;
    }
    console.warn(
      "[store] DATABASE_URL is not set — using the local JSON store at .data/brickrace.json"
    );
  }
  const store = new MemoryStore();
  await store.init();
  return store;
}

/** Test helper: replace the singleton with a fresh in-memory store. */
export function __setStoreForTests(store: BrickStore | null): void {
  storePromise = store ? Promise.resolve(store) : null;
}

export function parseJsonColumn<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return value as T;
}
