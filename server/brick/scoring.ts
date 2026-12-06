import {
  LeaderboardEntry,
  RunEvent,
  RunSummary,
  starsFromEvents,
} from "../../shared/brick";

export const MAX_RUN_MS = 6 * 60 * 60 * 1000;
export const MIN_STEP_MS = 250;

export function computeStars(events: RunEvent[], stepCount: number): number {
  return starsFromEvents(events, stepCount);
}

/**
 * Returns a human-readable error, or null when the submitted run is sane.
 * Times are client-reported (documented auth stub); this catches impossible
 * or malformed payloads without pretending to be cheat-proof.
 */
export function validateRun(input: {
  events: RunEvent[];
  stepCount: number;
  timeMs: number;
  misses: number;
}): string | null {
  const { events, stepCount, timeMs, misses } = input;
  if (!Number.isFinite(timeMs) || timeMs <= 0) return "Finish time is invalid";
  if (timeMs > MAX_RUN_MS) return "Finish time is too long";
  if (!Number.isInteger(misses) || misses < 0 || misses > 999) {
    return "Miss count is invalid";
  }
  if (stepCount < 1 || stepCount > 40) return "This set has an invalid step count";
  if (events.length !== stepCount) {
    return "Finish event does not cover every build step";
  }
  if (timeMs < stepCount * MIN_STEP_MS) {
    return "Finish time is faster than the build allows";
  }
  let previousTime = 0;
  let previousMisses = 0;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (event.step !== i) return "Build steps were submitted out of order";
    if (!Number.isFinite(event.t) || event.t < previousTime) {
      return "Step times are out of order";
    }
    if (!Number.isInteger(event.misses) || event.misses < previousMisses) {
      return "Miss counts cannot go down";
    }
    previousTime = event.t;
    previousMisses = event.misses;
  }
  if (events.length > 0 && events[events.length - 1].t > timeMs) {
    return "Finish time is earlier than the last step";
  }
  if (previousMisses !== misses) {
    return "Miss total does not match the step events";
  }
  return null;
}

/** Best race run per player, ranked by time then accuracy. */
export function buildLeaderboard(
  runs: Array<
    Pick<
      RunSummary,
      "playerId" | "playerName" | "timeMs" | "misses" | "stars" | "mode" | "createdAt"
    >
  >,
  creatorPlayerId: string
): LeaderboardEntry[] {
  const byPlayer = new Map<
    string,
    { best: (typeof runs)[number]; attempts: number }
  >();

  for (const run of runs) {
    if (run.mode !== "race") continue;
    const existing = byPlayer.get(run.playerId);
    if (!existing) {
      byPlayer.set(run.playerId, { best: run, attempts: 1 });
      continue;
    }
    existing.attempts += 1;
    const a = existing.best;
    const better =
      run.timeMs < a.timeMs ||
      (run.timeMs === a.timeMs && run.stars > a.stars) ||
      (run.timeMs === a.timeMs &&
        run.stars === a.stars &&
        run.misses < a.misses);
    if (better) existing.best = run;
  }

  return [...byPlayer.entries()]
    .map(([playerId, value]) => ({
      playerId,
      playerName: value.best.playerName,
      timeMs: value.best.timeMs,
      stars: value.best.stars,
      misses: value.best.misses,
      attempts: value.attempts,
      isCreator: playerId === creatorPlayerId,
      createdAt: value.best.createdAt,
    }))
    .sort(
      (a, b) =>
        a.timeMs - b.timeMs ||
        b.stars - a.stars ||
        a.misses - b.misses ||
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    )
    .map((entry, index) => ({ ...entry, rank: index + 1 }));
}

export function bestRunForPlayer(
  runs: RunSummary[],
  playerId: string,
  mode: "race" | "journey" = "race"
): RunSummary | null {
  const candidates = runs
    .filter((run) => run.playerId === playerId && run.mode === mode)
    .sort(
      (a, b) =>
        a.timeMs - b.timeMs ||
        b.stars - a.stars ||
        a.misses - b.misses
    );
  return candidates[0] ?? null;
}
