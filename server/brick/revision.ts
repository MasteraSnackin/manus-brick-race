import {
  Brick,
  BRICK_PALETTE,
  BrickColor,
  BrickSetData,
  brickId,
  buildParts,
  dominantColor,
  NEUTRAL_COLORS,
  VIVID_COLORS,
} from "../../shared/brick";
import { refreshDerivedData } from "./build";
import { hexToRgb } from "./image";

export interface RevisionResult {
  data: BrickSetData;
  reply: string;
  changes: string[];
}

const COLOR_WORDS: Array<[RegExp, BrickColor]> = [
  [/\bdark gray\b|\bdark grey\b|\bcharcoal\b/, "darkGray"],
  [/\blight gray\b|\blight grey\b|\bsilver\b/, "lightGray"],
  [/\bred\b|\bcrimson\b|\bscarlet\b|\bcherry\b/, "red"],
  [/\borange\b|\btangerine\b/, "orange"],
  [/\byellow\b|\bgold(en)?\b|\bsunshine\b/, "yellow"],
  [/\blime\b|\bneon\b/, "lime"],
  [/\bgreen\b|\bemerald\b|\bforest\b/, "green"],
  [/\bazure\b|\bcyan\b|\bteal\b|\bturquoise\b/, "azure"],
  [/\bblue\b|\bnavy\b|\bcobalt\b|\bocean\b/, "blue"],
  [/\bpurple\b|\bviolet\b|\bgrape\b|\blavender\b/, "purple"],
  [/\bpink\b|\brose\b|\bbubblegum\b|\bmagenta\b/, "pink"],
  [/\bwhite\b|\bsnow\b/, "white"],
  [/\btan\b|\bsand\b|\bbeige\b/, "tan"],
  [/\bbrown\b|\bchocolate\b|\bwood\b/, "brown"],
  [/\bgray\b|\bgrey\b/, "lightGray"],
  [/\bblack\b|\bink\b/, "black"],
];

const SIMILAR: Record<BrickColor, BrickColor[]> = {
  red: ["orange", "pink", "brown"],
  orange: ["red", "yellow", "tan"],
  yellow: ["orange", "lime", "white"],
  lime: ["green", "yellow"],
  green: ["lime", "azure", "brown"],
  azure: ["blue", "green"],
  blue: ["azure", "purple"],
  purple: ["pink", "blue"],
  pink: ["red", "purple"],
  white: ["lightGray", "tan"],
  tan: ["brown", "white"],
  brown: ["tan", "red"],
  lightGray: ["white", "darkGray"],
  darkGray: ["black", "lightGray"],
  black: ["darkGray", "brown"],
};

const DARKEN: Partial<Record<BrickColor, BrickColor>> = {
  white: "lightGray",
  lightGray: "darkGray",
  darkGray: "black",
  yellow: "orange",
  orange: "red",
  red: "brown",
  tan: "brown",
  pink: "purple",
  lime: "green",
  azure: "blue",
  blue: "darkGray",
  purple: "blue",
  green: "brown",
};

const BRIGHTEN: Partial<Record<BrickColor, BrickColor>> = {
  black: "darkGray",
  darkGray: "lightGray",
  brown: "tan",
  blue: "azure",
  purple: "pink",
  green: "lime",
  red: "orange",
  orange: "yellow",
  pink: "red",
  tan: "white",
};

function parseColor(message: string): BrickColor | null {
  for (const [pattern, color] of COLOR_WORDS) {
    if (pattern.test(message)) return color;
  }
  return null;
}

function dedupe(bricks: Brick[]): Brick[] {
  const map = new Map<string, Brick>();
  for (const brick of bricks) {
    const id = brickId(brick.x, brick.y, brick.z);
    map.set(id, { ...brick, id });
  }
  return [...map.values()];
}

function dominantNonNeutral(bricks: Brick[]): BrickColor {
  const parts = buildParts(bricks)
    .filter((part) => !NEUTRAL_COLORS.includes(part.color))
    .sort((a, b) => b.count - a.count);
  return parts[0]?.color ?? dominantColor(bricks);
}

function recolorDominant(bricks: Brick[], target: BrickColor): Brick[] {
  let source = dominantNonNeutral(bricks);
  if (source === target) {
    const alternative = buildParts(bricks)
      .filter(
        (part) => !NEUTRAL_COLORS.includes(part.color) && part.color !== target
      )
      .sort((a, b) => b.count - a.count)[0];
    if (!alternative) return bricks;
    source = alternative.color;
  }
  return bricks.map((brick) =>
    brick.color === source ? { ...brick, color: target } : brick
  );
}

function nearestColor(color: BrickColor, allowed: BrickColor[]): BrickColor {
  const source = hexToRgb(BRICK_PALETTE[color].hex);
  let best = allowed[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const candidate of allowed) {
    const rgb = hexToRgb(BRICK_PALETTE[candidate].hex);
    const dr = source.r - rgb.r;
    const dg = source.g - rgb.g;
    const db = source.b - rgb.b;
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestDistance) {
      bestDistance = d;
      best = candidate;
    }
  }
  return best;
}

function addPedestal(bricks: Brick[], gridH: number): Brick[] | null {
  if (gridH >= 12) return null;
  const footprint = new Set(bricks.map((brick) => `${brick.x},${brick.y}`));
  const shifted = bricks.map((brick) => ({ ...brick, z: brick.z + 1 }));
  for (const key of footprint) {
    const [x, y] = key.split(",").map(Number);
    shifted.push({ id: brickId(x, y, 0), x, y, z: 0, color: "darkGray" });
  }
  return dedupe(shifted);
}

function removePedestal(bricks: Brick[]): Brick[] | null {
  if (bricks.length < 16) return null;
  const bottom = bricks.filter((brick) => brick.z === 0);
  const footprint = new Set(bricks.map((brick) => `${brick.x},${brick.y}`));
  const isPlinth =
    bottom.length === footprint.size &&
    bottom.length >= 8 &&
    bottom.every((brick) => brick.color === "darkGray") &&
    bricks.some((brick) => brick.z > 0);
  if (isPlinth) {
    const shifted = bricks
      .filter((brick) => brick.z > 0)
      .map((brick) => ({ ...brick, z: brick.z - 1 }));
    return dedupe(shifted);
  }
  const top = Math.max(...bricks.map((brick) => brick.z));
  const trimmed = bricks.filter((brick) => brick.z !== top);
  return trimmed.length >= 12 ? trimmed : null;
}

function addBorder(bricks: Brick[], accent: BrickColor): Brick[] | null {
  const width = Math.max(...bricks.map((brick) => brick.x)) + 1;
  const depth = Math.max(...bricks.map((brick) => brick.y)) + 1;
  if (width + 2 > 12 || depth + 2 > 12) return null;
  const shifted = bricks.map((brick) => ({
    ...brick,
    x: brick.x + 1,
    y: brick.y + 1,
  }));
  const w = width + 2;
  const d = depth + 2;
  for (let x = 0; x < w; x++) {
    for (const y of [0, d - 1]) {
      shifted.push({ id: brickId(x, y, 0), x, y, z: 0, color: accent });
    }
  }
  for (let y = 1; y < d - 1; y++) {
    for (const x of [0, w - 1]) {
      shifted.push({ id: brickId(x, y, 0), x, y, z: 0, color: accent });
    }
  }
  return dedupe(shifted);
}

function removeBorder(bricks: Brick[]): Brick[] | null {
  const width = Math.max(...bricks.map((brick) => brick.x)) + 1;
  const depth = Math.max(...bricks.map((brick) => brick.y)) + 1;
  const isEdge = (brick: Brick) =>
    brick.x === 0 ||
    brick.y === 0 ||
    brick.x === width - 1 ||
    brick.y === depth - 1;
  const edgeBottom = bricks.filter((brick) => brick.z === 0 && isEdge(brick));
  const completeRing =
    edgeBottom.length === 2 * width + 2 * depth - 4 &&
    edgeBottom.every((brick) => brick.z === 0);
  if (completeRing) {
    const inner = bricks
      .filter((brick) => !(brick.z === 0 && isEdge(brick)))
      .map((brick) => ({ ...brick, x: brick.x - 1, y: brick.y - 1 }));
    return inner.length >= 12 ? dedupe(inner) : null;
  }
  const inner = bricks.filter((brick) => !isEdge(brick));
  if (inner.length < 12 || inner.length < bricks.length * 0.65) return null;
  return dedupe(inner.map((brick) => ({ ...brick, x: brick.x - 1, y: brick.y - 1 })));
}

function reducePalette(bricks: Brick[], keepCount: number): Brick[] {
  const counts = new Map<BrickColor, number>();
  for (const brick of bricks) {
    counts.set(brick.color, (counts.get(brick.color) ?? 0) + 1);
  }
  const keep = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, keepCount)
    .map(([color]) => color);
  if (keep.length === 0) return bricks;
  return bricks.map((brick) => ({
    ...brick,
    color: keep.includes(brick.color)
      ? brick.color
      : nearestColor(brick.color, keep),
  }));
}

function mirrorBuild(bricks: Brick[]): Brick[] | null {
  const width = Math.max(...bricks.map((brick) => brick.x)) + 1;
  const half = Math.floor(width / 2);
  const map = new Map<string, Brick>();
  for (const brick of bricks) {
    if (brick.x < half) {
      map.set(`${brick.x},${brick.y},${brick.z}`, brick);
      const mirrored = {
        ...brick,
        x: width - 1 - brick.x,
        id: brickId(width - 1 - brick.x, brick.y, brick.z),
      };
      map.set(`${mirrored.x},${mirrored.y},${mirrored.z}`, mirrored);
    } else if (brick.x === half) {
      map.set(`${brick.x},${brick.y},${brick.z}`, brick);
    }
  }
  const next = [...map.values()];
  return next.length >= 12 ? next : null;
}

function shiftColors(
  bricks: Brick[],
  mapping: Partial<Record<BrickColor, BrickColor>>,
  onlyDominant = false
): Brick[] {
  const dominant = dominantNonNeutral(bricks);
  return bricks.map((brick) => {
    if (onlyDominant && brick.color !== dominant) return brick;
    return { ...brick, color: mapping[brick.color] ?? brick.color };
  });
}

function rainbow(bricks: Brick[]): Brick[] {
  return bricks.map((brick) => ({
    ...brick,
    color:
      VIVID_COLORS[
        (brick.x * 3 + brick.y * 5 + brick.z * 7) % VIVID_COLORS.length
      ],
  }));
}

export function applyRevision(data: BrickSetData, message: string): RevisionResult {
  let bricks = data.bricks.map((brick) => ({ ...brick }));
  let baseplate = data.baseplate;
  let maxPerStep: number | undefined;
  const changes: string[] = [];
  const lower = message.toLowerCase().trim();
  const color = parseColor(lower);
  const wantsAll = /\b(all|everything|whole|entire|every)\b/.test(lower);
  const wantsMore = /\bmore\b/.test(lower) || /\b\w{3,}er\b/.test(lower);

  if (color) {
    if (wantsAll) {
      bricks = bricks.map((brick) => ({ ...brick, color }));
      changes.push(`repainted every brick ${BRICK_PALETTE[color].label.toLowerCase()}`);
    } else if (wantsMore) {
      const similar = SIMILAR[color];
      bricks = bricks.map((brick) =>
        similar.includes(brick.color) ? { ...brick, color } : brick
      );
      bricks = recolorDominant(bricks, color);
      changes.push(`pushed the palette toward ${BRICK_PALETTE[color].label.toLowerCase()}`);
    } else {
      bricks = recolorDominant(bricks, color);
      changes.push(`made the main colour ${BRICK_PALETTE[color].label.toLowerCase()}`);
    }
  }

  if (/rainbow|colorful|multicolou?r/.test(lower)) {
    bricks = rainbow(bricks);
    changes.push("gave every brick a rainbow colour");
  }

  if (/\btaller\b|\bheight\b|\braise\b|\btower\b/.test(lower)) {
    const next = addPedestal(bricks, data.grid.h);
    if (next) {
      bricks = next;
      changes.push("added a layer so the build stands taller");
    }
  }

  if (/\bshorter\b|\bflatter\b|\blower\b|\bsquash\b/.test(lower)) {
    const next = removePedestal(bricks);
    if (next) {
      bricks = next;
      changes.push("took off a layer for a lower profile");
    }
  }

  if (/\bbigger\b|\bwider\b|\blarger\b|\bexpand\b/.test(lower)) {
    const next = addBorder(bricks, dominantNonNeutral(bricks));
    if (next) {
      bricks = next;
      changes.push("added a stud border to widen the footprint");
    }
  }

  if (/\bsmaller\b|\btinier\b|\bcompact\b|\bshrink\b/.test(lower)) {
    const next = removeBorder(bricks);
    if (next) {
      bricks = next;
      changes.push("trimmed the outer ring to make it more compact");
    }
  }

  if (/simpl|fewer steps|less steps|\beasy\b/.test(lower)) {
    bricks = reducePalette(bricks, 3);
    maxPerStep = 7;
    changes.push("simplified the palette and packed the steps");
  }

  if (/more detail|more steps|harder|complex/.test(lower)) {
    maxPerStep = 3;
    changes.push("split the build into smaller, more detailed steps");
  }

  if (/symmetr|mirror|balanced/.test(lower)) {
    const next = mirrorBuild(bricks);
    if (next) {
      bricks = next;
      changes.push("mirrored the build so both sides match");
    }
  }

  if (/remove (the )?base|no base/.test(lower)) {
    baseplate = null;
    changes.push("removed the baseplate");
  } else if (/add (a )?base|baseplate|plinth/.test(lower)) {
    baseplate = baseplate ?? { w: data.grid.w + 2, d: data.grid.d + 2, color: "darkGray" };
    changes.push("gave it a sturdy baseplate");
  }

  if (!color) {
    if (/darker|darker still|night mode|dark mode/.test(lower)) {
      bricks = shiftColors(bricks, DARKEN, true);
      changes.push("shaded the main colour a little darker");
    }
    if (/brighter|brighter still|light mode|lighter/.test(lower)) {
      bricks = shiftColors(bricks, BRIGHTEN, true);
      changes.push("brightened the main colour");
    }
  }

  if (changes.length === 0) {
    // A friendly, deterministic fallback beats a dead end in a chat.
    const current = dominantNonNeutral(bricks);
    const index = VIVID_COLORS.indexOf(current);
    const target = VIVID_COLORS[(index + 3 + (lower.length % 3)) % VIVID_COLORS.length];
    bricks = recolorDominant(bricks, target);
    changes.push(`kept the shape and swapped the main colour to ${BRICK_PALETTE[target].label.toLowerCase()}`);
  }

  const nextData = refreshDerivedData(
    { ...data, bricks, baseplate },
    { baseplate, maxPerStep }
  );

  const reply = `Done — ${changes.join(", ")}. The build is now ${nextData.bricks.length} pieces across ${nextData.steps.length} steps.`;

  return { data: nextData, reply, changes };
}
