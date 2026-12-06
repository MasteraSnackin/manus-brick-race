import {
  ChatMessage,
  RunEvent,
  seededRandom,
  starsFromEvents,
} from "../../shared/brick";
import { BrickStore } from "../store";
import { generateFromPrompt } from "./build";

const DEMO_SETS = [
  { id: "demo-rocket", prompt: "rocket", title: "Orbit Rocket" },
  { id: "demo-house", prompt: "house", title: "Sunny Cottage" },
  { id: "demo-heart", prompt: "heart", title: "Pocket Heart" },
] as const;

function welcomeChat(title: string): ChatMessage[] {
  return [
    {
      role: "assistant",
      text: `Built ${title} for you. Ask me for a change — try “more red”, “taller”, “simpler” or “rainbow”.`,
      at: new Date().toISOString(),
    },
  ];
}

function sampleEvents(
  stepCount: number,
  timeMs: number,
  misses: number,
  seed: number
): RunEvent[] {
  const random = seededRandom(seed);
  const events: RunEvent[] = [];
  let previousTime = 0;
  let previousMisses = 0;
  for (let i = 0; i < stepCount; i++) {
    const base = ((i + 1) / stepCount) * timeMs * 0.88;
    const jitter = (random() - 0.5) * (timeMs * 0.04);
    const time = Math.max(previousTime + 120, Math.min(timeMs - 40, base + jitter));
    const targetMisses = Math.floor(((i + 1) * misses) / stepCount);
    const cumulative = Math.max(previousMisses, targetMisses);
    events.push({ step: i, t: Math.round(time), misses: cumulative });
    previousTime = time;
    previousMisses = cumulative;
  }
  return events;
}

/**
 * Seeds demo content on every boot. Demo sets are regenerated so improvements
 * to the brickifier reach reviewers; user-created sets are never touched.
 */
export async function seedDemoContent(store: BrickStore): Promise<void> {
  const now = new Date();
  let rocketSteps = 12;

  for (const demo of DEMO_SETS) {
    const generated = generateFromPrompt(demo.prompt, demo.title);
    if (demo.id === "demo-rocket") rocketSteps = generated.data.steps.length;
    const existing = await store.getSet(demo.id);
    if (existing) {
      await store.updateSet(demo.id, {
        title: demo.title,
        description: generated.description,
        data: generated.data,
        accent: generated.accent,
        isDemo: true,
        status: "locked",
        updatedAt: now,
      });
      continue;
    }
    await store.createSet({
      id: demo.id,
      title: demo.title,
      sourceType: "demo",
      prompt: null,
      description: generated.description,
      data: generated.data,
      thumbnail: null,
      accent: generated.accent,
      ownerTokenHash: null,
      ownerName: "Manus Studio",
      isDemo: true,
      status: "locked",
      revisionCount: 0,
      chat: welcomeChat(demo.title),
      createdAt: now,
      updatedAt: now,
    });
  }

  let room = await store.getRoomByCode("DEMO");
  if (!room) {
    room = {
      id: "demo-room",
      code: "DEMO",
      setId: "demo-rocket",
      name: "Demo Builders",
      creatorPlayerId: "demo-studio",
      creatorName: "Manus Studio",
      createdAt: now,
    };
    await store.createRoom(room);
  }

  // Keep the demo room feeling inhabited: creator plus the three seeded racers.
  for (const member of [
    { playerId: "demo-studio", name: "Manus Studio" },
    { playerId: "demo-maya", name: "Maya" },
    { playerId: "demo-leo", name: "Leo" },
    { playerId: "demo-sam", name: "Sam" },
  ]) {
    await store.upsertMember(room.id, member.playerId, member.name);
  }

  if ((await store.countRunsByRoom(room.id)) === 0) {
    const samples = [
      {
        id: "seed-run-maya",
        playerId: "demo-maya",
        playerName: "Maya",
        timeMs: 41_200,
        misses: 0,
        seed: 11,
        minutesAgo: 42,
      },
      {
        id: "seed-run-leo",
        playerId: "demo-leo",
        playerName: "Leo",
        timeMs: 55_800,
        misses: 2,
        seed: 23,
        minutesAgo: 27,
      },
      {
        id: "seed-run-sam",
        playerId: "demo-sam",
        playerName: "Sam",
        timeMs: 68_300,
        misses: 5,
        seed: 37,
        minutesAgo: 12,
      },
    ];
    for (const sample of samples) {
      const events = sampleEvents(rocketSteps, sample.timeMs, sample.misses, sample.seed);
      await store.createRun({
        id: sample.id,
        setId: "demo-rocket",
        roomId: room.id,
        playerId: sample.playerId,
        playerName: sample.playerName,
        timeMs: sample.timeMs,
        misses: sample.misses,
        stars: starsFromEvents(events, rocketSteps),
        mode: "race",
        events,
        createdAt: new Date(now.getTime() - sample.minutesAgo * 60_000),
      });
    }
  }
}
