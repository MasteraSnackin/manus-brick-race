import { describe, expect, it, vi } from "vitest";
import {
  assertValidSetData,
  BRICK_COLOR_KEYS,
  brickId,
  BrickSetData,
  colorSymbol,
  liveStars,
  starsFor,
  starsFromCleanRatio,
  starsFromEvents,
  accuracyPct,
  RunEvent,
} from "../../shared/brick";
import { buildLeaderboard, validateRun } from "./scoring";
import {
  COMPLEXITY_IMAGE_COLORS,
  COMPLEXITY_IMAGE_GRID,
  COMPLEXITY_MAX_STEPS,
  finalizeSet,
  generateFromImage,
  generateFromPrompt,
  titleCase,
} from "./build";
import { generateFromImageGrid } from "./image";
import { applyRevision } from "./revision";
import { brandHeavyFilter } from "./brandFilter";

function cleanEvents(steps: number, base = 1000): RunEvent[] {
  return Array.from({ length: steps }, (_, index) => ({
    step: index,
    t: (index + 1) * base,
    misses: 0,
  }));
}

describe("palette accessibility", () => {
  it("gives every brick colour a unique non-empty symbol", () => {
    const symbols = BRICK_COLOR_KEYS.map(colorSymbol);
    expect(symbols.every((symbol) => symbol.trim().length > 0)).toBe(true);
    expect(new Set(symbols).size).toBe(symbols.length);
  });
});

describe("scoring", () => {
  it("maps clean ratios to stars at the documented thresholds", () => {
    expect(starsFromCleanRatio(1)).toBe(3);
    expect(starsFromCleanRatio(0.9)).toBe(3);
    expect(starsFromCleanRatio(0.89)).toBe(2);
    expect(starsFromCleanRatio(0.7)).toBe(2);
    expect(starsFromCleanRatio(0.69)).toBe(1);
    expect(starsFromCleanRatio(0)).toBe(1);
  });

  it("computes live stars from misses per step", () => {
    expect(starsFor(0, 10)).toBe(3);
    expect(starsFor(1, 10)).toBe(3);
    expect(starsFor(2, 10)).toBe(2);
    expect(starsFor(3, 10)).toBe(2);
    expect(starsFor(4, 10)).toBe(1);
    expect(starsFor(0, 0)).toBe(1);
  });

  it("counts a step clean only when its miss count did not increase", () => {
    const events: RunEvent[] = cleanEvents(10).map((event, index) => ({
      ...event,
      misses: index >= 4 ? 1 : 0,
    }));
    expect(starsFromEvents(events, 10)).toBe(3);
    expect(accuracyPct(events, 10)).toBe(90);

    const twice: RunEvent[] = cleanEvents(10).map((event, index) => ({
      ...event,
      misses: index >= 8 ? 2 : index >= 4 ? 1 : 0,
    }));
    expect(starsFromEvents(twice, 10)).toBe(2);
    expect(accuracyPct(twice, 10)).toBe(80);
  });

  it("keeps live stars consistent with final clean-step scoring", () => {
    expect(liveStars([], 0, 16)).toBe(3);
    // Five wrong picks before the first placement dirty only the first step.
    expect(liveStars([], 5, 16)).toBe(3);

    const spread: RunEvent[] = cleanEvents(10).map((event, index) => ({
      ...event,
      misses: index >= 8 ? 4 : index >= 6 ? 3 : index >= 4 ? 2 : index >= 2 ? 1 : 0,
    }));
    const completed = spread.filter((event) => event.step < 9);
    expect(liveStars(completed, 4, 10)).toBe(starsFromEvents(spread, 10));
  });

  it("validates complete, ordered runs", () => {
    const events = cleanEvents(6);
    expect(
      validateRun({ events, stepCount: 6, timeMs: 6000, misses: 0 })
    ).toBeNull();
    expect(
      validateRun({ events, stepCount: 6, timeMs: 1000, misses: 0 })
    ).toMatch(/faster/);
    expect(
      validateRun({ events: events.slice(0, 5), stepCount: 6, timeMs: 6000, misses: 0 })
    ).toMatch(/every build step/);
    expect(
      validateRun({
        events: [...events].reverse().map((event, index) => ({ ...event, step: index })),
        stepCount: 6,
        timeMs: 6000,
        misses: 0,
      })
    ).not.toBeNull();
    expect(
      validateRun({
        events: events.map((event, index) => ({ ...event, misses: index > 2 ? 1 : 0 })),
        stepCount: 6,
        timeMs: 6000,
        misses: 0,
      })
    ).toMatch(/Miss total/);
  });

  it("ranks the best run per player by time, then stars, then misses", () => {
    const base = {
      createdAt: new Date("2026-01-01T00:00:00Z"),
      mode: "race" as const,
    };
    const leaderboard = buildLeaderboard(
      [
        { ...base, playerId: "a", playerName: "Ada", timeMs: 5000, stars: 2, misses: 2 },
        { ...base, playerId: "a", playerName: "Ada", timeMs: 4500, stars: 2, misses: 3 },
        { ...base, playerId: "b", playerName: "Bo", timeMs: 4500, stars: 3, misses: 1 },
        { ...base, playerId: "b", playerName: "Bo", timeMs: 9000, stars: 1, misses: 5 },
        { ...base, playerId: "c", playerName: "Cy", timeMs: 4500, stars: 3, misses: 0 },
        { ...base, playerId: "c", playerName: "Cy", timeMs: 4500, stars: 1, misses: 0, mode: "journey" as const },
      ],
      "c"
    );
    expect(leaderboard.map((entry) => entry.playerName)).toEqual(["Cy", "Bo", "Ada"]);
    expect(leaderboard[0].rank).toBe(1);
    expect(leaderboard[0].isCreator).toBe(true);
    expect(leaderboard[2].attempts).toBe(2);
    expect(leaderboard[2].timeMs).toBe(4500);
  });
});

describe("set schema", () => {
  it("accepts a generated set and rejects broken data", () => {
    const { data } = generateFromPrompt("a small rocket");
    expect(() => assertValidSetData(data)).not.toThrow();
    expect(data.steps.length).toBeGreaterThan(0);
    expect(data.steps.length).toBeLessThanOrEqual(16);

    const allStepIds = data.steps.flatMap((step) => step.brickIds);
    expect(new Set(allStepIds).size).toBe(data.bricks.length);
    expect(allStepIds.length).toBe(data.bricks.length);
    expect(data.parts.reduce((total, part) => total + part.count, 0)).toBe(data.bricks.length);

    expect(() =>
      assertValidSetData({ ...data, bricks: [], steps: [], parts: [] } as BrickSetData)
    ).toThrow(/no bricks/);
    expect(() =>
      assertValidSetData({ ...data, grid: { ...data.grid, w: 0 } })
    ).toThrow(/grid/);
  });
});

describe("procedural generator", () => {
  it("builds deterministic brick sets from a prompt", () => {
    const first = generateFromPrompt("a friendly duck");
    const second = generateFromPrompt("a friendly duck");
    expect(second.templateKey).toBe(first.templateKey);
    expect(second.data).toEqual(first.data);
    expect(first.data.bricks.length).toBeGreaterThan(0);
    expect(first.data.steps.every((step) => step.brickIds.length <= 24)).toBe(true);
    expect(first.accent).toBeTruthy();
  });

  it("honours quick, standard and detailed build pace", () => {
    const quick = generateFromPrompt("a small rocket", undefined, { complexity: "quick" }).data;
    const standard = generateFromPrompt("a small rocket", undefined, { complexity: "standard" }).data;
    const detailed = generateFromPrompt("a small rocket", undefined, { complexity: "detailed" }).data;
    expect(quick.steps.length).toBeLessThanOrEqual(standard.steps.length);
    expect(standard.steps.length).toBeLessThanOrEqual(detailed.steps.length);
    expect(quick.steps.length).toBeGreaterThanOrEqual(6);
    expect(quick.steps.length).toBeLessThanOrEqual(COMPLEXITY_MAX_STEPS.quick);
    expect(standard.steps.length).toBeLessThanOrEqual(COMPLEXITY_MAX_STEPS.standard);
    expect(detailed.steps.length).toBeLessThanOrEqual(COMPLEXITY_MAX_STEPS.detailed);
    expect(quick.steps.length).toBeLessThanOrEqual(detailed.steps.length);
  });

  it("falls back to a template for unknown prompts and honours titles", () => {
    const generated = generateFromPrompt("something entirely unrecognisable", "my little model");
    expect(generated.data.bricks.length).toBeGreaterThan(0);
    expect(generated.title).toBe("My Little Model");
    expect(titleCase("the red house of doom")).toBe("The Red House of Doom");
  });

  it("turns a pixel grid into a valid mosaic with an accent colour", () => {
    const grid = {
      w: 8,
      h: 8,
      pixels: Array.from({ length: 64 }, () => "#d62828"),
    };
    const result = generateFromImageGrid(grid);
    expect(result.bricks.length).toBeGreaterThan(0);
    expect(result.accent).toBe("red");
    const generated = generateFromImage(grid, "red square");
    expect(() => assertValidSetData(generated.data)).not.toThrow();
    expect(generated.title).toBe("Red Square");
    expect(generated.description.length).toBeGreaterThan(10);
  });

  it("adapts a 24×24 photo sample to the build pace", () => {
    const grid = {
      w: 24,
      h: 24,
      pixels: Array.from({ length: 24 * 24 }, (_, index) => {
        const x = index % 24;
        const y = Math.floor(index / 24);
        if (x < 12 && y < 12) return "#d62828";
        if (x >= 12 && y < 12) return "#2456d6";
        if (x < 12) return "#f6c026";
        return "#2a9d4a";
      }),
    };
    for (const complexity of ["quick", "standard", "detailed"] as const) {
      const generated = generateFromImage(grid, "test photo", { complexity });
      expect(generated.data.grid.w).toBe(COMPLEXITY_IMAGE_GRID[complexity]);
      expect(generated.data.grid.d).toBe(COMPLEXITY_IMAGE_GRID[complexity]);
      expect(generated.data.parts.length).toBeLessThanOrEqual(
        COMPLEXITY_IMAGE_COLORS[complexity]
      );
      expect(generated.data.steps.length).toBeLessThanOrEqual(
        COMPLEXITY_MAX_STEPS[complexity]
      );
      expect(() => assertValidSetData(generated.data)).not.toThrow();
    }
  });

  it("never upscales detail the browser did not sample", () => {
    const grid = {
      w: 8,
      h: 8,
      pixels: Array.from({ length: 64 }, () => "#2456d6"),
    };
    const result = generateFromImageGrid(grid, { targetSize: 12 });
    expect(result.width).toBe(8);
    expect(result.depth).toBe(8);
  });

  it("keeps flat graphics flat and folds a lone speckle into its neighbour", () => {
    const pixels = Array.from({ length: 144 }, () => "#2456d6");
    pixels[73] = "#f25f9c";
    const result = generateFromImageGrid(
      { w: 12, h: 12, pixels },
      { targetSize: 12, maxColors: 8 }
    );
    expect(result.palette).toEqual(["blue"]);
    expect(result.reliefCount).toBe(0);
    expect(result.bricks.every((brick) => brick.color === "blue")).toBe(true);
    expect(result.bricks.every((brick) => brick.z === 0)).toBe(true);
  });

  it("raises only the bright side of a high-contrast photo", () => {
    const grid = {
      w: 24,
      h: 24,
      pixels: Array.from({ length: 24 * 24 }, (_, index) => {
        const x = index % 24;
        return x < 12 ? "#7a4e2d" : "#f4f1e8";
      }),
    };
    const result = generateFromImageGrid(grid, {
      targetSize: 12,
      maxColors: 6,
    });
    expect(result.reliefCount).toBeGreaterThan(0);
    const raised = result.bricks.filter((brick) => brick.z > 0);
    expect(raised.length).toBe(result.reliefCount);
    expect(raised.every((brick) => brick.color === "white")).toBe(true);
    expect(raised.every((brick) => brick.x >= 6)).toBe(true);
  });

  it("keeps a colour gradient readable instead of flattening it", () => {
    const grid = {
      w: 24,
      h: 24,
      pixels: Array.from({ length: 24 * 24 }, (_, index) => {
        const x = index % 24;
        const t = x / 23;
        const r = Math.round(214 + (36 - 214) * t);
        const g = Math.round(40 + (86 - 40) * t);
        const b = Math.round(40 + (214 - 40) * t);
        return `#${[r, g, b]
          .map((value) => value.toString(16).padStart(2, "0"))
          .join("")}`;
      }),
    };
    const result = generateFromImageGrid(grid, {
      targetSize: 12,
      maxColors: 8,
    });
    expect(result.palette.length).toBeGreaterThanOrEqual(3);
    expect(new Set(result.bricks.map((brick) => brick.color)).size).toBeGreaterThanOrEqual(3);
  });
});

describe("chat revisions", () => {
  it("recolours the build from a colour word", () => {
    const base = generateFromPrompt("a small rocket").data;
    const result = applyRevision(base, "make it blue please");
    expect(result.changes.length).toBeGreaterThan(0);
    expect(result.reply.length).toBeGreaterThan(10);
    expect(result.data.bricks.some((brick) => brick.color === "blue")).toBe(true);
    expect(() => assertValidSetData(result.data)).not.toThrow();
  });

  it("adds height when asked to make it taller", () => {
    const base = generateFromPrompt("a small house").data;
    const before = Math.max(...base.bricks.map((brick) => brick.z));
    const result = applyRevision(base, "make it taller");
    const after = Math.max(...result.data.bricks.map((brick) => brick.z));
    expect(after).toBeGreaterThan(before);
    expect(() => assertValidSetData(result.data)).not.toThrow();
  });

  it("mirrors the build across the baseplate", () => {
    const palette = ["red", "blue", "yellow", "green"] as const;
    const bricks = Array.from({ length: 12 }, (_, index) => {
      const x = index % 4;
      const y = Math.floor(index / 4);
      return { id: brickId(x, y, 0), x, y, z: 0, color: palette[x] };
    });
    const base = finalizeSet(bricks);
    const result = applyRevision(base, "mirror the model");
    const atRight = result.data.bricks.find((brick) => brick.x === 3);
    expect(atRight?.color).toBe("red");
    expect(result.data.bricks.find((brick) => brick.x === 0)?.color).toBe("red");
    expect(() => assertValidSetData(result.data)).not.toThrow();
  });

  it("simplifies to a small palette", () => {
    const base = generateFromPrompt("a castle").data;
    const result = applyRevision(base, "simplify the colours");
    expect(result.data.parts.length).toBeLessThanOrEqual(3);
    expect(() => assertValidSetData(result.data)).not.toThrow();
  });

  it("returns a helpful fallback for unrecognised requests", () => {
    const base = generateFromPrompt("a tree").data;
    const result = applyRevision(base, "could you add a tiny door?");
    expect(result.reply.length).toBeGreaterThan(10);
    expect(() => assertValidSetData(result.data)).not.toThrow();
  });
});

describe("brandHeavyFilter stub", () => {
  it("allows ordinary prompts without flagging", () => {
    const result = brandHeavyFilter("a red rocket with blue fins");
    expect(result.allowed).toBe(true);
    expect(result.flagged).toBe(false);
    expect(result.warnings).toEqual([]);
  });

  it("flags brand-heavy prompts but still allows private generation", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = brandHeavyFilter("a LEGO Star Wars X-wing");
    expect(result.allowed).toBe(true);
    expect(result.flagged).toBe(true);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
