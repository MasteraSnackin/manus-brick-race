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
    steps: buildSteps(bricks, options.maxPerStep),
    parts: buildParts(bricks),
  };
  assertValidSetData(data);
  return data;
}

export function generateFromPrompt(prompt: string, requestedTitle?: string): GeneratedSet {
  const template = pickTemplate(prompt);
  const bricks = buildTemplate(template);
  const data = finalizeSet(bricks);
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
  requestedTitle?: string
): GeneratedSet {
  const result = generateFromImageGrid(grid);
  const data = finalizeSet(result.bricks);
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
    steps: buildSteps(bricks, options.maxPerStep),
    parts: buildParts(bricks),
  };
  assertValidSetData(next);
  return next;
}
