import crypto from "node:crypto";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import {
  BrickColor,
  ChatMessage,
  RunEvent,
  setStats,
} from "../shared/brick";
import { brandHeavyFilter } from "./brick/brandFilter";
import { generateFromImage, generateFromPrompt } from "./brick/build";
import { applyRevision } from "./brick/revision";
import {
  buildLeaderboard,
  computeStars,
  validateRun,
} from "./brick/scoring";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { getStore, RoomRow, RunRow, SetRow } from "./store";
import { broadcastRoom } from "./roomEvents";

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function matchesToken(token: string | undefined, hash: string | null): boolean {
  if (!token || !hash) return false;
  const provided = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(hash, "hex");
  return (
    provided.length === expected.length &&
    crypto.timingSafeEqual(provided, expected)
  );
}

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function makeInviteCode(length = 6): string {
  let code = "";
  for (let i = 0; i < length; i++) {
    code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return code;
}

async function uniqueInviteCode(): Promise<string> {
  const store = await getStore();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = makeInviteCode();
    if (!(await store.getRoomByCode(code))) return code;
  }
  throw new TRPCError({
    code: "INTERNAL_SERVER_ERROR",
    message: "Could not allocate an invite code — please try again.",
  });
}

interface AccessOptions {
  ownerToken?: string;
  inviteCode?: string;
}

async function loadSetForAccess(
  setId: string,
  options: AccessOptions
): Promise<{ set: SetRow; canEdit: boolean }> {
  const store = await getStore();
  const set = await store.getSet(setId);
  if (!set) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "We couldn't find that brick set.",
    });
  }
  if (set.isDemo) return { set, canEdit: false };
  if (matchesToken(options.ownerToken, set.ownerTokenHash)) {
    return { set, canEdit: true };
  }
  if (options.inviteCode) {
    const room = await store.getRoomByCode(options.inviteCode);
    if (room?.setId === set.id) return { set, canEdit: false };
  }
  throw new TRPCError({
    code: "FORBIDDEN",
    message:
      "This set is private. Open it in the browser that created it, or use a room invite link.",
  });
}

async function requireEditableSet(
  setId: string,
  ownerToken: string
): Promise<SetRow> {
  const { set, canEdit } = await loadSetForAccess(setId, { ownerToken });
  if (!canEdit) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Only the creator can change this set.",
    });
  }
  return set;
}

function setDto(set: SetRow, canEdit: boolean) {
  return {
    id: set.id,
    title: set.title,
    description: set.description,
    sourceType: set.sourceType,
    prompt: canEdit ? set.prompt : null,
    accent: set.accent,
    thumbnail: set.thumbnail,
    status: set.status,
    revisionCount: set.revisionCount,
    isDemo: set.isDemo,
    canEdit,
    ownerName: set.ownerName,
    createdAt: set.createdAt,
    updatedAt: set.updatedAt,
    data: set.data,
    chat: canEdit ? set.chat : [],
  };
}

function setSummary(set: SetRow) {
  const stats = setStats(set.data);
  return {
    id: set.id,
    title: set.title,
    description: set.description,
    sourceType: set.sourceType,
    accent: set.accent,
    thumbnail: set.thumbnail,
    status: set.status,
    revisionCount: set.revisionCount,
    isDemo: set.isDemo,
    ownerName: set.ownerName,
    createdAt: set.createdAt,
    updatedAt: set.updatedAt,
    parts: set.data.parts,
    ...stats,
  };
}

const PRESENCE_TTL_MS = 25_000;
type PresenceStatus = "lobby" | "room" | "racing";
interface PresenceEntry {
  playerId: string;
  name: string;
  status: PresenceStatus;
  lastSeen: number;
}
const roomPresence = new Map<string, Map<string, PresenceEntry>>();

function activePresence(code: string): Array<Omit<PresenceEntry, "lastSeen">> {
  const now = Date.now();
  const entries = roomPresence.get(code);
  if (!entries) return [];
  for (const [playerId, entry] of entries) {
    if (now - entry.lastSeen > PRESENCE_TTL_MS) entries.delete(playerId);
  }
  if (entries.size === 0) {
    roomPresence.delete(code);
    return [];
  }
  return [...entries.values()].map(({ playerId, name, status }) => ({ playerId, name, status }));
}

function roomDto(
  room: RoomRow,
  set: SetRow,
  members: Array<{ playerId: string; name: string; joinedAt: Date }>,
  runs: RunRow[],
  canEdit = false
) {
  return {
    code: room.code,
    name: room.name,
    setId: room.setId,
    creatorPlayerId: room.creatorPlayerId,
    creatorName: room.creatorName,
    createdAt: room.createdAt,
    members: members.map((member) => ({
      playerId: member.playerId,
      name: member.name,
      joinedAt: member.joinedAt,
      isCreator: member.playerId === room.creatorPlayerId,
    })),
    leaderboard: buildLeaderboard(
      runs.map((run) => ({
        playerId: run.playerId,
        playerName: run.playerName,
        timeMs: run.timeMs,
        misses: run.misses,
        stars: run.stars,
        mode: run.mode,
        createdAt: run.createdAt,
      })),
      room.creatorPlayerId
    ),
    journeyFinishes: runs.filter((run) => run.mode === "journey").length,
    activePlayers: activePresence(room.code),
    set: setDto(set, canEdit),
  };
}

const playerNameSchema = z
  .string()
  .trim()
  .min(1, "Add your name so friends know who built it.")
  .max(24, "Keep your name to 24 characters.");

const playerIdSchema = z.string().trim().min(8).max(64);

const eventSchema = z.object({
  step: z.number().int().min(0).max(40),
  t: z.number().int().min(0),
  misses: z.number().int().min(0).max(999),
});

const imageGridSchema = z
  .object({
    w: z.number().int().min(3).max(12),
    h: z.number().int().min(3).max(12),
    pixels: z
      .array(z.string().regex(/^#[0-9a-fA-F]{6}$/))
      .min(9)
      .max(144),
  })
  .refine((grid) => grid.pixels.length === grid.w * grid.h, {
    message: "Image grid is incomplete.",
  });

const thumbnailSchema = z
  .string()
  .max(220_000, "That image preview is too large.")
  .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/);

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  sets: router({
    demos: publicProcedure.query(async () => {
      const store = await getStore();
      const ids = ["demo-rocket", "demo-house", "demo-heart"];
      const sets = await store.getSets(ids);
      const byId = new Map(sets.map((set) => [set.id, set]));
      return ids
        .map((id) => byId.get(id))
        .filter((set): set is SetRow => Boolean(set))
        .map(setSummary);
    }),

    create: publicProcedure
      .input(
        z
          .object({
            sourceType: z.enum(["prompt", "image"]),
            prompt: z.string().trim().min(3).max(280).optional(),
            image: imageGridSchema.optional(),
            title: z.string().trim().max(60).optional(),
            thumbnail: thumbnailSchema.optional(),
            creatorName: z.string().trim().max(40).optional(),
            complexity: z.enum(["quick", "standard", "detailed"]).optional(),
          })
          .refine(
            (input) =>
              (input.sourceType === "prompt" && Boolean(input.prompt)) ||
              (input.sourceType === "image" && Boolean(input.image)),
            { message: "Add a prompt or an image before generating." }
          )
      )
      .mutation(async ({ input }) => {
        if (input.prompt) brandHeavyFilter(input.prompt);
        let generated;
        try {
          generated =
            input.sourceType === "image" && input.image
              ? generateFromImage(input.image, input.title, {
                  complexity: input.complexity,
                })
              : generateFromPrompt(input.prompt ?? "brick", input.title, {
                  complexity: input.complexity,
                });
        } catch (error) {
          console.error("[sets.create] generation failed", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message:
              "We couldn't stack that build. Try a different photo or prompt.",
          });
        }

        const store = await getStore();
        const id = nanoid(12);
        const ownerToken = nanoid(32);
        const now = new Date();
        const title = generated.title;
        const chat: ChatMessage[] = [
          {
            role: "assistant",
            text: `Built ${title} for you: ${generated.data.bricks.length} pieces across ${generated.data.steps.length} steps. Ask me for a change — try “more red”, “taller”, “simpler” or “rainbow”.`,
            at: now.toISOString(),
          },
        ];
        await store.createSet({
          id,
          title,
          sourceType: input.sourceType,
          prompt: input.prompt ?? null,
          description: generated.description,
          data: generated.data,
          thumbnail: input.sourceType === "image" ? input.thumbnail ?? null : null,
          accent: generated.accent,
          ownerTokenHash: hashToken(ownerToken),
          ownerName: input.creatorName?.trim() || "You",
          isDemo: false,
          status: "draft",
          revisionCount: 0,
          chat,
          createdAt: now,
          updatedAt: now,
        });
        const set = await store.getSet(id);
        if (!set) throw new Error("Set disappeared after creation");
        return { set: setDto(set, true), ownerToken };
      }),

    get: publicProcedure
      .input(
        z.object({
          id: z.string().min(1).max(24),
          ownerToken: z.string().max(64).optional(),
          inviteCode: z.string().trim().max(12).optional(),
        })
      )
      .query(async ({ input }) => {
        const { set, canEdit } = await loadSetForAccess(input.id, {
          ownerToken: input.ownerToken,
          inviteCode: input.inviteCode,
        });
        return setDto(set, canEdit);
      }),

    listMine: publicProcedure
      .input(
        z.object({
          items: z
            .array(
              z.object({
                id: z.string().min(1).max(24),
                token: z.string().min(8).max(64),
              })
            )
            .max(40),
        })
      )
      .query(async ({ input }) => {
        const store = await getStore();
        const sets = await store.getSets(input.items.map((item) => item.id));
        const tokens = new Map(input.items.map((item) => [item.id, item.token]));
        return sets
          .filter(
            (set) =>
              !set.isDemo && matchesToken(tokens.get(set.id), set.ownerTokenHash)
          )
          .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
          .map(setSummary);
      }),

    revise: publicProcedure
      .input(
        z.object({
          id: z.string().min(1).max(24),
          ownerToken: z.string().min(8).max(64),
          message: z.string().trim().min(2).max(240),
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        const set = await requireEditableSet(input.id, input.ownerToken);
        if (set.status === "locked") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message:
              "This build is locked. Every racer assembles the same set, so it can't change now.",
          });
        }
        let revision;
        try {
          revision = applyRevision(set.data, input.message);
        } catch (error) {
          console.error("[sets.revise] revision failed", error);
          throw new TRPCError({
            code: "INTERNAL_SERVER_ERROR",
            message: "That change didn't fit. Try a simpler instruction.",
          });
        }
        const now = new Date();
        const chat: ChatMessage[] = [
          ...set.chat,
          { role: "creator", text: input.message, at: now.toISOString() },
          { role: "assistant", text: revision.reply, at: now.toISOString() },
        ];
        await store.updateSet(set.id, {
          data: revision.data,
          accent: set.accent,
          chat,
          revisionCount: set.revisionCount + 1,
          updatedAt: now,
        });
        const updated = await store.getSet(set.id);
        if (!updated) throw new Error("Set disappeared after revision");
        return {
          set: setDto(updated, true),
          reply: revision.reply,
          changes: revision.changes,
        };
      }),

    remix: publicProcedure
      .input(
        z.object({
          id: z.string().min(1).max(24),
          ownerToken: z.string().max(64).optional(),
          inviteCode: z.string().trim().max(12).optional(),
          creatorName: z.string().trim().max(40).optional(),
          title: z.string().trim().max(60).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const { set } = await loadSetForAccess(input.id, {
          ownerToken: input.ownerToken,
          inviteCode: input.inviteCode,
        });
        const store = await getStore();
        const id = nanoid(12);
        const ownerToken = nanoid(32);
        const now = new Date();
        const title = input.title?.trim() || `${set.title} remix`;
        const chat: ChatMessage[] = [
          {
            role: "assistant",
            text: `Remixed ${set.title} into your own studio copy. Ask for a change — try “more colour”, “taller”, “simpler” or “rainbow” — then lock it and invite friends.`,
            at: now.toISOString(),
          },
        ];
        await store.createSet({
          id,
          title,
          sourceType: "remix",
          prompt: set.prompt,
          description: `A remix of ${set.title}. ${set.description}`,
          data: set.data,
          thumbnail: set.thumbnail,
          accent: set.accent,
          ownerTokenHash: hashToken(ownerToken),
          ownerName: input.creatorName?.trim() || "You",
          isDemo: false,
          status: "draft",
          revisionCount: 0,
          chat,
          createdAt: now,
          updatedAt: now,
        });
        const created = await store.getSet(id);
        if (!created) throw new Error("Remix disappeared after creation");
        return { set: setDto(created, true), ownerToken };
      }),

    lock: publicProcedure
      .input(
        z.object({
          id: z.string().min(1).max(24),
          ownerToken: z.string().min(8).max(64),
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        const set = await requireEditableSet(input.id, input.ownerToken);
        if (set.status !== "locked") {
          await store.updateSet(set.id, { status: "locked", updatedAt: new Date() });
        }
        const updated = await store.getSet(set.id);
        if (!updated) throw new Error("Set disappeared after locking");
        return setDto(updated, true);
      }),
  }),

  rooms: router({
    forSet: publicProcedure
      .input(
        z.object({
          setId: z.string().min(1).max(24),
          ownerToken: z.string().min(8).max(64),
        })
      )
      .query(async ({ input }) => {
        const set = await requireEditableSet(input.setId, input.ownerToken);
        const store = await getStore();
        const rooms = await store.getRoomsBySet(set.id);
        if (rooms.length === 0) return null;
        const room = rooms[0];
        const [members, runs] = await Promise.all([
          store.getMembers(room.id),
          store.getRunsByRoom(room.id),
        ]);
        return roomDto(room, set, members, runs, true);
      }),

    create: publicProcedure
      .input(
        z.object({
          setId: z.string().min(1).max(24),
          ownerToken: z.string().min(8).max(64),
          playerId: playerIdSchema,
          playerName: playerNameSchema,
          name: z.string().trim().max(60).optional(),
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        const set = await requireEditableSet(input.setId, input.ownerToken);
        if (set.status !== "locked") {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Lock the build before inviting friends to race it.",
          });
        }
        const code = await uniqueInviteCode();
        const room: RoomRow = {
          id: nanoid(12),
          code,
          setId: set.id,
          name: input.name?.trim() || `${set.title} room`,
          creatorPlayerId: input.playerId,
          creatorName: input.playerName,
          createdAt: new Date(),
        };
        await store.createRoom(room);
        await store.upsertMember(room.id, input.playerId, input.playerName);
        const members = await store.getMembers(room.id);
        broadcastRoom(room.code);
        return roomDto(room, set, members, []);
      }),

    get: publicProcedure
      .input(z.object({ code: z.string().trim().min(3).max(12) }))
      .query(async ({ input }) => {
        const store = await getStore();
        const room = await store.getRoomByCode(input.code);
        if (!room) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "That invite code doesn't match a room. Check the link and try again.",
          });
        }
        const set = await store.getSet(room.setId);
        if (!set) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "This room's brick set is missing.",
          });
        }
        const [members, runs] = await Promise.all([
          store.getMembers(room.id),
          store.getRunsByRoom(room.id),
        ]);
        return roomDto(room, set, members, runs);
      }),

    heartbeat: publicProcedure
      .input(
        z.object({
          code: z.string().trim().min(3).max(12),
          playerId: playerIdSchema,
          playerName: playerNameSchema,
          status: z.enum(["lobby", "room", "racing"]).default("room"),
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        const room = await store.getRoomByCode(input.code);
        if (!room) {
          throw new TRPCError({ code: "NOT_FOUND", message: "That room no longer exists." });
        }
        await store.upsertMember(room.id, input.playerId, input.playerName);
        let entries = roomPresence.get(room.code);
        if (!entries) {
          entries = new Map();
          roomPresence.set(room.code, entries);
        }
        const previous = entries.get(input.playerId);
        entries.set(input.playerId, {
          playerId: input.playerId,
          name: input.playerName,
          status: input.status,
          lastSeen: Date.now(),
        });
        if (!previous || previous.status !== input.status || previous.name !== input.playerName) {
          broadcastRoom(room.code);
        }
        return { ok: true as const, activePlayers: activePresence(room.code) };
      }),

    join: publicProcedure
      .input(
        z.object({
          code: z.string().trim().min(3).max(12),
          playerId: playerIdSchema,
          playerName: playerNameSchema,
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        const room = await store.getRoomByCode(input.code);
        if (!room) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "That invite code doesn't match a room. Check the link and try again.",
          });
        }
        await store.upsertMember(room.id, input.playerId, input.playerName);
        broadcastRoom(room.code);
        const [set, members, runs] = await Promise.all([
          store.getSet(room.setId),
          store.getMembers(room.id),
          store.getRunsByRoom(room.id),
        ]);
        if (!set) throw new TRPCError({ code: "NOT_FOUND", message: "Set missing" });
        return roomDto(room, set, members, runs);
      }),
  }),

  runs: router({
    submit: publicProcedure
      .input(
        z.object({
          runId: z.string().trim().min(6).max(24),
          setId: z.string().min(1).max(24),
          roomCode: z.string().trim().max(12).optional(),
          ownerToken: z.string().max(64).optional(),
          playerId: playerIdSchema,
          playerName: playerNameSchema,
          timeMs: z.number().int().positive(),
          misses: z.number().int().min(0).max(999),
          mode: z.enum(["race", "journey"]),
          events: z.array(eventSchema).min(1).max(40),
        })
      )
      .mutation(async ({ input }) => {
        const store = await getStore();
        let room: RoomRow | null = null;
        let set: SetRow;
        if (input.roomCode) {
          room = await store.getRoomByCode(input.roomCode);
          if (!room || room.setId !== input.setId) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "That room doesn't match this build.",
            });
          }
          set = (await store.getSet(input.setId)) as SetRow;
          if (!set) throw new TRPCError({ code: "NOT_FOUND", message: "Set missing" });
        } else {
          const access = await loadSetForAccess(input.setId, {
            ownerToken: input.ownerToken,
          });
          set = access.set;
        }

        const stepCount = set.data.steps.length;
        const error = validateRun({
          events: input.events as RunEvent[],
          stepCount,
          timeMs: input.timeMs,
          misses: input.misses,
        });
        if (error) {
          throw new TRPCError({ code: "BAD_REQUEST", message: error });
        }

        const existing = await store.getRun(input.runId);
        if (existing) {
          const allRuns = room
            ? await store.getRunsByRoom(room.id)
            : await store.getRunsBySetAndPlayer(input.setId, input.playerId);
          const leaderboard = room
            ? buildLeaderboard(
                allRuns.map((run) => ({ ...run })),
                room.creatorPlayerId
              )
            : [];
          return {
            runId: existing.id,
            duplicate: true,
            stars: existing.stars,
            rank:
              input.mode === "race"
                ? (leaderboard.find(
                    (entry) => entry.playerId === existing.playerId
                  )?.rank ?? null)
                : null,
            personalBest: false,
            leaderboard,
          };
        }

        if (room) {
          await store.upsertMember(room.id, input.playerId, input.playerName);
        }

        const stars = computeStars(input.events as RunEvent[], stepCount);
        const run: RunRow = {
          id: input.runId,
          setId: input.setId,
          roomId: room?.id ?? null,
          playerId: input.playerId,
          playerName: input.playerName,
          timeMs: input.timeMs,
          misses: input.misses,
          stars,
          mode: input.mode,
          events: input.events as RunEvent[],
          createdAt: new Date(),
        };
        await store.createRun(run);
        if (room) broadcastRoom(room.code);

        const allRuns = room
          ? await store.getRunsByRoom(room.id)
          : await store.getRunsBySetAndPlayer(input.setId, input.playerId);
        const leaderboard = room
          ? buildLeaderboard(
              allRuns.map((entry) => ({ ...entry })),
              room.creatorPlayerId
            )
          : [];
        const ownBest = allRuns
          .filter((entry) => entry.playerId === input.playerId && entry.mode === "race")
          .sort((a, b) => a.timeMs - b.timeMs)[0];

        return {
          runId: run.id,
          duplicate: false,
          stars,
          rank:
            input.mode === "race"
              ? (leaderboard.find((entry) => entry.playerId === input.playerId)
                  ?.rank ?? null)
              : null,
          personalBest:
            input.mode === "race" && ownBest ? ownBest.id === run.id : false,
          leaderboard,
        };
      }),

    best: publicProcedure
      .input(
        z.object({
          setId: z.string().min(1).max(24),
          playerId: playerIdSchema,
          targetPlayerId: playerIdSchema.optional(),
          ownerToken: z.string().max(64).optional(),
          inviteCode: z.string().trim().max(12).optional(),
        })
      )
      .query(async ({ input }) => {
        const { set } = await loadSetForAccess(input.setId, {
          ownerToken: input.ownerToken,
          inviteCode: input.inviteCode,
        });
        const store = await getStore();
        const targetPlayerId = input.targetPlayerId ?? input.playerId;
        if (targetPlayerId !== input.playerId) {
          if (!input.inviteCode) {
            throw new TRPCError({
              code: "FORBIDDEN",
              message: "Open a room invite to race a friend's ghost.",
            });
          }
          const room = await store.getRoomByCode(input.inviteCode);
          if (!room || room.setId !== set.id) {
            throw new TRPCError({ code: "FORBIDDEN", message: "That room doesn't match this build." });
          }
          const members = await store.getMembers(room.id);
          if (!members.some((member) => member.playerId === targetPlayerId)) {
            throw new TRPCError({ code: "FORBIDDEN", message: "That builder isn't in this room." });
          }
        }
        const runs = await store.getRunsBySetAndPlayer(set.id, targetPlayerId);
        const best = runs
          .filter((run) => run.mode === "race")
          .sort((a, b) => a.timeMs - b.timeMs)[0];
        if (!best) return null;
        return {
          id: best.id,
          timeMs: best.timeMs,
          stars: best.stars,
          misses: best.misses,
          events: best.events,
          createdAt: best.createdAt,
          playerName: best.playerName,
        };
      }),
  }),
});

export type AppRouter = typeof appRouter;
