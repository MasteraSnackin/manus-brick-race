/**
 * Shared brick domain model.
 *
 * This module is intentionally dependency-free: the Vite client, the Express
 * server and Vitest all import the same types, palette and scoring helpers so
 * a set looks and scores identically everywhere.
 */

export const BRICK_PALETTE = {
  red: { hex: "#D62828", label: "Brick Red", symbol: "●" },
  orange: { hex: "#F77F00", label: "Tangerine", symbol: "▲" },
  yellow: { hex: "#F6C026", label: "Sunshine", symbol: "★" },
  lime: { hex: "#8AC926", label: "Lime", symbol: "✚" },
  green: { hex: "#2A9D4A", label: "Grass Green", symbol: "■" },
  azure: { hex: "#00A6C8", label: "Azure", symbol: "◆" },
  blue: { hex: "#2456D6", label: "Cobalt", symbol: "▼" },
  purple: { hex: "#7B4BC9", label: "Grape", symbol: "✦" },
  pink: { hex: "#F25F9C", label: "Bubblegum", symbol: "♥" },
  white: { hex: "#F4F1E8", label: "Cloud White", symbol: "○" },
  tan: { hex: "#D9B98B", label: "Sand", symbol: "▰" },
  brown: { hex: "#7A4E2D", label: "Chocolate", symbol: "◒" },
  lightGray: { hex: "#A8ADB4", label: "Light Gray", symbol: "◇" },
  darkGray: { hex: "#4E5560", label: "Dark Gray", symbol: "◼" },
  black: { hex: "#22252B", label: "Ink Black", symbol: "◈" },
} as const;

export type BrickColor = keyof typeof BRICK_PALETTE;

export const BRICK_COLOR_KEYS = Object.keys(BRICK_PALETTE) as BrickColor[];

/** Colors that read as "neutral" when a revision asks for "more red". */
export const NEUTRAL_COLORS: BrickColor[] = [
  "white",
  "tan",
  "lightGray",
  "darkGray",
  "black",
];

/** The vivid palette used for rainbow revisions and confetti. */
export const VIVID_COLORS: BrickColor[] = [
  "red",
  "orange",
  "yellow",
  "lime",
  "green",
  "azure",
  "blue",
  "purple",
  "pink",
];

export function isBrickColor(value: unknown): value is BrickColor {
  return typeof value === "string" && value in BRICK_PALETTE;
}

export function colorHex(color: BrickColor): string {
  return BRICK_PALETTE[color].hex;
}

export function colorLabel(color: BrickColor): string {
  return BRICK_PALETTE[color].label;
}

export function colorSymbol(color: BrickColor): string {
  return BRICK_PALETTE[color].symbol;
}

export interface Brick {
  /** Stable id derived from the grid position, e.g. "3-2-1". */
  id: string;
  /** Grid column (0..w-1). */
  x: number;
  /** Grid depth (0..d-1). */
  y: number;
  /** Height layer (0 = sitting on the baseplate). */
  z: number;
  color: BrickColor;
}

export interface BrickStep {
  index: number;
  color: BrickColor;
  title: string;
  brickIds: string[];
}

export interface BrickPart {
  color: BrickColor;
  count: number;
}

export interface BrickSetData {
  grid: { w: number; d: number; h: number };
  baseplate: { w: number; d: number; color: BrickColor } | null;
  bricks: Brick[];
  steps: BrickStep[];
  parts: BrickPart[];
}

export interface ChatMessage {
  role: "creator" | "assistant";
  text: string;
  at: string;
}

export interface RunEvent {
  /** Zero-based step index. */
  step: number;
  /** Milliseconds since the countdown finished. */
  t: number;
  /** Cumulative wrong picks when this step was placed. */
  misses: number;
}

export interface RunSummary {
  id: string;
  playerId: string;
  playerName: string;
  timeMs: number;
  misses: number;
  stars: number;
  mode: "race" | "journey";
  createdAt: string | Date;
}

export interface LeaderboardEntry {
  rank: number;
  playerId: string;
  playerName: string;
  timeMs: number;
  stars: number;
  misses: number;
  attempts: number;
  isCreator: boolean;
  createdAt: string | Date;
}

export const MAX_BRICKS_PER_STEP = 5;

export function brickId(x: number, y: number, z: number): string {
  return `${x}-${y}-${z}`;
}

/**
 * Group bricks into colour/layer batches. Race steps are batches of the same
 * colour so the parts tray can offer one correct colour card per step.
 *
 * The chunk size adapts so short builds still get enough steps to feel like a
 * build and large builds never become a 30-step marathon.
 */
export function buildSteps(
  bricks: Brick[],
  preferredMax = MAX_BRICKS_PER_STEP,
  options: { maxSteps?: number; minSteps?: number; mergeLayers?: boolean } = {}
): BrickStep[] {
  const colorOrder = new Map(BRICK_COLOR_KEYS.map((c, i) => [c, i]));
  const sorted = [...bricks].sort((a, b) => {
    if (a.z !== b.z) return a.z - b.z;
    const ca = colorOrder.get(a.color) ?? 99;
    const cb = colorOrder.get(b.color) ?? 99;
    if (ca !== cb) return ca - cb;
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  const groups = new Map<string, Brick[]>();
  for (const brick of sorted) {
    const key = options.mergeLayers ? brick.color : `${brick.z}:${brick.color}`;
    const list = groups.get(key);
    if (list) list.push(brick);
    else groups.set(key, [brick]);
  }

  const orderedGroups = [...groups.values()];

  const chunk = (size: number): BrickStep[] => {
    const steps: BrickStep[] = [];
    for (const group of orderedGroups) {
      const color = group[0].color;
      for (let i = 0; i < group.length; i += size) {
        const slice = group.slice(i, i + size);
        steps.push({
          index: steps.length,
          color,
          title: `${BRICK_PALETTE[color].label} · layer ${slice[0].z + 1}`,
          brickIds: slice.map((b) => b.id),
        });
      }
    }
    return steps;
  };

  const maxSteps = Math.max(6, Math.min(16, options.maxSteps ?? 16));
  const minSteps = Math.max(3, Math.min(maxSteps, options.minSteps ?? 6));
  let size = Math.max(2, preferredMax);
  let steps = chunk(size);
  // Large templates (a house with four wall layers) need bigger batches to
  // stay a short, playable race. A batch is still one colour, so the parts
  // tray stays a single clear choice per step.
  while (steps.length > maxSteps && size < 40) {
    size += 1;
    steps = chunk(size);
  }
  while (steps.length < minSteps && size > 2) {
    size -= 1;
    steps = chunk(size);
  }
  return steps.map((step, index) => ({ ...step, index }));
}

export function buildParts(bricks: Brick[]): BrickPart[] {
  const counts = new Map<BrickColor, number>();
  for (const brick of bricks) {
    counts.set(brick.color, (counts.get(brick.color) ?? 0) + 1);
  }
  return BRICK_COLOR_KEYS.filter((color) => counts.has(color)).map((color) => ({
    color,
    count: counts.get(color) ?? 0,
  }));
}

export function dominantColor(bricks: Brick[]): BrickColor {
  const parts = buildParts(bricks);
  if (parts.length === 0) return "red";
  return parts.reduce((best, part) => (part.count > best.count ? part : best))
    .color;
}

export function computeGrid(bricks: Brick[]): BrickSetData["grid"] {
  let w = 0;
  let d = 0;
  let h = 0;
  for (const brick of bricks) {
    w = Math.max(w, brick.x + 1);
    d = Math.max(d, brick.y + 1);
    h = Math.max(h, brick.z + 1);
  }
  return { w, d, h };
}

/**
 * Accuracy stars. A "clean" step is one placed without any wrong pick since
 * the previous step. 3 stars at >= 90% clean steps, 2 at >= 70%, else 1.
 */
export function starsFromCleanRatio(ratio: number): number {
  if (ratio >= 0.9) return 3;
  if (ratio >= 0.7) return 2;
  return 1;
}

export function starsFor(misses: number, steps: number): number {
  if (steps <= 0) return 1;
  return starsFromCleanRatio(Math.max(0, 1 - misses / steps));
}

/** Exact stars from a run's placement events. */
export function starsFromEvents(events: RunEvent[], steps: number): number {
  if (steps <= 0 || events.length === 0) return 1;
  let previousMisses = 0;
  let clean = 0;
  for (const event of events) {
    if (event.misses <= previousMisses) clean += 1;
    previousMisses = Math.max(previousMisses, event.misses);
  }
  return starsFromCleanRatio(clean / steps);
}

/**
 * Live star projection using the same clean-step rule as the final score.
 * A step is dirty once its cumulative miss count increases; repeated wrong
 * picks on the same step only dirty that one step.
 */
export function liveStars(
  events: RunEvent[],
  pendingMisses: number,
  steps: number
): number {
  if (steps <= 0) return 1;
  let previousMisses = 0;
  let dirty = 0;
  for (const event of events) {
    if (event.misses > previousMisses) dirty += 1;
    previousMisses = Math.max(previousMisses, event.misses);
  }
  if (pendingMisses > previousMisses) dirty += 1;
  return starsFromCleanRatio(Math.max(0, 1 - dirty / steps));
}

export function accuracyPct(events: RunEvent[], steps: number): number {
  if (steps <= 0 || events.length === 0) return 0;
  let previousMisses = 0;
  let clean = 0;
  for (const event of events) {
    if (event.misses <= previousMisses) clean += 1;
    previousMisses = Math.max(previousMisses, event.misses);
  }
  return Math.round((clean / steps) * 100);
}

export function formatTime(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const tenths = Math.floor((safe % 1000) / 100);
  return `${minutes}:${seconds.toString().padStart(2, "0")}.${tenths}`;
}

export function formatClock(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  const minutes = Math.floor(safe / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const hundredths = Math.floor((safe % 1000) / 10);
  return `${minutes}:${seconds.toString().padStart(2, "0")}.${hundredths
    .toString()
    .padStart(2, "0")}`;
}

export function setStats(data: BrickSetData): {
  pieces: number;
  steps: number;
  colors: number;
} {
  return {
    pieces: data.bricks.length,
    steps: data.steps.length,
    colors: data.parts.length,
  };
}

/** Small deterministic PRNG so trays and revisions are stable per seed. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const result = [...items];
  const random = seededRandom(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * Four part cards for a step: the correct colour plus three plausible wrong
 * colours drawn from the build. Deterministic for a given step.
 */
export function trayOptions(
  correct: BrickColor,
  paletteInSet: BrickColor[],
  seed: number
): BrickColor[] {
  const pool = [
    ...paletteInSet.filter((color) => color !== correct),
    ...VIVID_COLORS.filter((color) => color !== correct),
    ...BRICK_COLOR_KEYS.filter((color) => color !== correct),
  ];
  const unique: BrickColor[] = [];
  for (const color of pool) {
    if (!unique.includes(color)) unique.push(color);
    if (unique.length === 3) break;
  }
  return shuffleWithSeed([correct, ...unique], seed);
}

export function assertValidSetData(data: BrickSetData): void {
  if (!data.grid || data.grid.w < 1 || data.grid.d < 1) {
    throw new Error("Brick set has an invalid grid");
  }
  if (data.bricks.length === 0) throw new Error("Brick set has no bricks");
  if (data.bricks.length > 400) throw new Error("Brick set is too large");
  if (data.steps.length < 1) throw new Error("Brick set has no steps");

  const brickIds = new Set<string>();
  for (const brick of data.bricks) {
    if (!isBrickColor(brick.color)) {
      throw new Error(`Unknown brick colour: ${brick.color}`);
    }
    if (
      brick.x < 0 ||
      brick.y < 0 ||
      brick.z < 0 ||
      brick.x >= data.grid.w ||
      brick.y >= data.grid.d ||
      brick.z >= data.grid.h
    ) {
      throw new Error(`Brick ${brick.id} is outside the grid`);
    }
    if (brickIds.has(brick.id)) throw new Error(`Duplicate brick ${brick.id}`);
    brickIds.add(brick.id);
  }

  const inSteps = new Set<string>();
  for (const step of data.steps) {
    if (step.brickIds.length === 0) throw new Error("Empty step");
    for (const id of step.brickIds) {
      if (!brickIds.has(id)) throw new Error(`Step references unknown ${id}`);
      if (inSteps.has(id)) throw new Error(`Brick ${id} appears in two steps`);
      inSteps.add(id);
    }
  }
  if (inSteps.size !== brickIds.size) {
    throw new Error("Some bricks are not covered by a step");
  }

  const counted = new Map<string, number>();
  for (const brick of data.bricks) {
    counted.set(brick.color, (counted.get(brick.color) ?? 0) + 1);
  }
  for (const part of data.parts) {
    if ((counted.get(part.color) ?? 0) !== part.count) {
      throw new Error(`Part count mismatch for ${part.color}`);
    }
    counted.delete(part.color);
  }
  if (counted.size > 0) throw new Error("Parts list is missing colours");
}
