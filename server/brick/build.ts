import {
  assertValidSetData,
  Brick,
  BrickColor,
  BrickSetData,
  buildParts,
  buildSteps,
  computeGrid,
  dominantColor,
} from "../../shared/brick";
import { generateFromImageGrid, ImageGrid, imageSetDescription } from "./image";
import { buildTemplate, pickTemplate } from "./templates";

export interface GeneratedSet {
  data: BrickSetData;
  accent: BrickColor;
  title: string;
  description: string;
  templateKey: string;
}

export type BuildComplexity = "quick" | "standard" | "detailed";

export const COMPLEXITY_BATCH_TARGET: Record<BuildComplexity, number> = {
  quick: 10,
  standard: 5,
  detailed: 3,
};

export const COMPLEXITY_MAX_STEPS: Record<BuildComplexity, number> = {
  quick: 8,
  standard: 12,
  detailed: 16,
};

/** Finished mosaic size, in studs, for each build pace. */
export const COMPLEXITY_IMAGE_GRID: Record<BuildComplexity, number> = {
  quick: 8,
  standard: 10,
  detailed: 12,
};

/** Palette budget for each build pace. */
export const COMPLEXITY_IMAGE_COLORS: Record<BuildComplexity, number> = {
  quick: 6,
  standard: 7,
  detailed: 8,
};

export function titleCase(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) =>
      word.length <= 2 && /^(a|an|of|to|in|on|the|and|or)$/i.test(word)
        ? word.toLowerCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(" ")
    .slice(0, 60);
}

export function finalizeSet(
  bricks: Brick[],
  options: {
    baseplateColor?: BrickColor;
    baseplatePad?: number;
    maxPerStep?: number;
    maxSteps?: number;
    mergeLayers?: boolean;
  } = {}
): BrickSetData {
  if (bricks.length === 0) throw new Error("Cannot build an empty set");
  const grid = computeGrid(bricks);
  const pad = options.baseplatePad ?? 2;
  const baseplate = {
    w: grid.w + pad,
    d: grid.d + pad,
    color: options.baseplateColor ?? "darkGray",
  };
  const data: BrickSetData = {
    grid,
    baseplate,
    bricks,
    steps: buildSteps(bricks, options.maxPerStep, {
      maxSteps: options.maxSteps,
      mergeLayers: options.mergeLayers,
    }),
    parts: buildParts(bricks),
  };
  assertValidSetData(data);
  return data;
}

export function generateFromPrompt(
  prompt: string,
  requestedTitle?: string,
  options: { complexity?: BuildComplexity } = {}
): GeneratedSet {
  const template = pickTemplate(prompt);
  const bricks = buildTemplate(template);
  const complexity = options.complexity ?? "standard";
  const data = finalizeSet(bricks, {
    maxPerStep: COMPLEXITY_BATCH_TARGET[complexity],
    maxSteps: COMPLEXITY_MAX_STEPS[complexity],
    mergeLayers: complexity === "quick",
  });
  const title = requestedTitle?.trim()
    ? titleCase(requestedTitle)
    : template.title;
  return {
    data,
    accent: dominantColor(bricks),
    title,
    description: template.description,
    templateKey: template.key,
  };
}

export function generateFromImage(
  grid: ImageGrid,
  requestedTitle?: string,
  options: { complexity?: BuildComplexity } = {}
): GeneratedSet {
  const complexity = options.complexity ?? "standard";
  const result = generateFromImageGrid(grid, {
    targetSize: COMPLEXITY_IMAGE_GRID[complexity],
    maxColors: COMPLEXITY_IMAGE_COLORS[complexity],
  });
  const data = finalizeSet(result.bricks, {
    maxPerStep: COMPLEXITY_BATCH_TARGET[complexity],
    maxSteps: COMPLEXITY_MAX_STEPS[complexity],
    mergeLayers: complexity === "quick",
  });
  return {
    data,
    accent: result.accent,
    title: requestedTitle?.trim() ? titleCase(requestedTitle) : "Photo Mosaic",
    description: imageSetDescription(result),
    templateKey: "image",
  };
}

/** Rebuild derived fields after a revision moved, removed or recoloured bricks. */
export function refreshDerivedData(
  data: BrickSetData,
  options: {
    baseplate?: BrickSetData["baseplate"];
    maxPerStep?: number;
    maxSteps?: number;
    mergeLayers?: boolean;
  } = {}
): BrickSetData {
  const bricks = [...data.bricks].sort(
    (a, b) => a.z - b.z || a.y - b.y || a.x - b.x
  );
  if (bricks.length === 0) throw new Error("Revision removed every brick");
  const grid = computeGrid(bricks);
  const baseplate =
    options.baseplate === undefined
      ? data.baseplate
      : options.baseplate;
  const next: BrickSetData = {
    grid,
    baseplate: baseplate
      ? {
          ...baseplate,
          w: Math.max(baseplate.w, grid.w + 2),
          d: Math.max(baseplate.d, grid.d + 2),
        }
      : null,
    bricks,
    steps: buildSteps(bricks, options.maxPerStep, {
      maxSteps: options.maxSteps,
      mergeLayers: options.mergeLayers,
    }),
    parts: buildParts(bricks),
  };
  assertValidSetData(next);
  return next;
}
