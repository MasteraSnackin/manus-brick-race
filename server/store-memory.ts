import fs from "node:fs/promises";
import path from "node:path";
import {
  BrickStore,
  MemberRow,
  RoomRow,
  RunRow,
  SetRow,
} from "./store";

interface Snapshot {
  sets: SetRow[];
  rooms: RoomRow[];
  members: MemberRow[];
  runs: RunRow[];
  nextMemberId: number;
}

const EMPTY: Snapshot = {
  sets: [],
  rooms: [],
  members: [],
  runs: [],
  nextMemberId: 1,
};

function reviveDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

/**
 * Zero-configuration store used when DATABASE_URL is absent (fresh clone,
 * offline laptop, unit tests). It persists to a JSON file with atomic
 * temp-file renames so `pnpm dev` still keeps creator sets between restarts.
 */
export class MemoryStore implements BrickStore {
  private snapshot: Snapshot = { ...EMPTY, sets: [], rooms: [], members: [], runs: [] };
  private readonly filePath: string | null;
  private writeChain: Promise<void> = Promise.resolve();
  private loaded = false;

  constructor(options: { filePath?: string | null } = {}) {
    this.filePath =
      options.filePath === undefined
        ? process.env.BRICKRACE_STORE_FILE ??
          path.join(process.cwd(), ".data", "brickrace.json")
        : options.filePath;
  }

  async init(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.filePath) return;
    try {
      const raw = await fs.readFile(this.filePath, "utf8");
      const parsed = JSON.parse(raw) as Snapshot;
      this.snapshot = {
        sets: (parsed.sets ?? []).map((row) => ({
          ...row,
          createdAt: reviveDate(row.createdAt),
          updatedAt: reviveDate(row.updatedAt),
        })),
        rooms: (parsed.rooms ?? []).map((row) => ({
          ...row,
          createdAt: reviveDate(row.createdAt),
        })),
        members: (parsed.members ?? []).map((row) => ({
          ...row,
          joinedAt: reviveDate(row.joinedAt),
        })),
        runs: (parsed.runs ?? []).map((row) => ({
          ...row,
          createdAt: reviveDate(row.createdAt),
        })),
        nextMemberId: parsed.nextMemberId ?? 1,
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        console.warn("[store-memory] Could not read store file:", error);
      }
    }
  }

  private async persist(): Promise<void> {
    if (!this.filePath) return;
    const payload = JSON.stringify(this.snapshot, null, 2);
    this.writeChain = this.writeChain.then(async () => {
      await fs.mkdir(path.dirname(this.filePath as string), { recursive: true });
      const temp = `${this.filePath}.tmp`;
      await fs.writeFile(temp, payload, "utf8");
      await fs.rename(temp, this.filePath as string);
    });
    await this.writeChain;
  }

  async createSet(row: SetRow): Promise<void> {
    if (this.snapshot.sets.some((set) => set.id === row.id)) {
      throw new Error(`Set ${row.id} already exists`);
    }
    this.snapshot.sets.push({ ...row });
    await this.persist();
  }

  async getSet(id: string): Promise<SetRow | null> {
    return this.snapshot.sets.find((set) => set.id === id) ?? null;
  }

  async getSets(ids: string[]): Promise<SetRow[]> {
    const wanted = new Set(ids);
    return this.snapshot.sets.filter((set) => wanted.has(set.id));
  }

  async updateSet(id: string, patch: Partial<SetRow>): Promise<void> {
    const index = this.snapshot.sets.findIndex((set) => set.id === id);
    if (index === -1) throw new Error(`Set ${id} not found`);
    this.snapshot.sets[index] = {
      ...this.snapshot.sets[index],
      ...patch,
      updatedAt: patch.updatedAt ?? new Date(),
    };
    await this.persist();
  }

  async createRoom(row: RoomRow): Promise<void> {
    if (this.snapshot.rooms.some((room) => room.code === row.code)) {
      throw new Error(`Room code ${row.code} already exists`);
    }
    this.snapshot.rooms.push({ ...row });
    await this.persist();
  }

  async getRoomByCode(code: string): Promise<RoomRow | null> {
    return (
      this.snapshot.rooms.find(
        (room) => room.code.toUpperCase() === code.toUpperCase()
      ) ?? null
    );
  }

  async getRoomsBySet(setId: string): Promise<RoomRow[]> {
    return this.snapshot.rooms
      .filter((room) => room.setId === setId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async upsertMember(
    roomId: string,
    playerId: string,
    name: string
  ): Promise<MemberRow> {
    const existing = this.snapshot.members.find(
      (member) => member.roomId === roomId && member.playerId === playerId
    );
    if (existing) {
      existing.name = name;
      await this.persist();
      return existing;
    }
    const member: MemberRow = {
      id: this.snapshot.nextMemberId++,
      roomId,
      playerId,
      name,
      joinedAt: new Date(),
    };
    this.snapshot.members.push(member);
    await this.persist();
    return member;
  }

  async getMembers(roomId: string): Promise<MemberRow[]> {
    return this.snapshot.members
      .filter((member) => member.roomId === roomId)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  }

  async createRun(row: RunRow): Promise<void> {
    if (this.snapshot.runs.some((run) => run.id === row.id)) {
      throw new Error(`Run ${row.id} already exists`);
    }
    this.snapshot.runs.push({ ...row });
    await this.persist();
  }

  async getRun(id: string): Promise<RunRow | null> {
    return this.snapshot.runs.find((run) => run.id === id) ?? null;
  }

  async getRunsByRoom(roomId: string): Promise<RunRow[]> {
    return this.snapshot.runs
      .filter((run) => run.roomId === roomId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async getRunsBySet(setId: string): Promise<RunRow[]> {
    return this.snapshot.runs.filter((run) => run.setId === setId);
  }

  async getRunsBySetAndPlayer(
    setId: string,
    playerId: string
  ): Promise<RunRow[]> {
    return this.snapshot.runs.filter(
      (run) => run.setId === setId && run.playerId === playerId
    );
  }

  async countRunsByRoom(roomId: string): Promise<number> {
    return this.snapshot.runs.filter((run) => run.roomId === roomId).length;
  }
}
