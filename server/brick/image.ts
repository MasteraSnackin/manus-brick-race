import {
  Brick,
  BRICK_COLOR_KEYS,
  BRICK_PALETTE,
  BrickColor,
  brickId,
  buildParts,
  dominantColor,
} from "../../shared/brick";

export interface ImageGrid {
  w: number;
  h: number;
  /** Row-major hex colors, e.g. "#d62828". */
  pixels: string[];
}

export interface ImageMosaicOptions {
  /** Longest side of the finished mosaic, in studs. Defaults to 8. */
  targetSize?: number;
  /** How many palette colours the mosaic may use. Defaults to 6. */
  maxColors?: number;
  /** Raise bright, high-contrast cells into a bas-relief. Defaults to true. */
  relief?: boolean;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

interface Lab {
  l: number;
  a: number;
  b: number;
}

interface Cell {
  x: number;
  y: number;
  rgb: Rgb;
}

const PALETTE_RGB: Array<{ color: BrickColor; rgb: Rgb; lab: Lab }> =
  BRICK_COLOR_KEYS.map((color) => {
    const rgb = hexToRgb(BRICK_PALETTE[color].hex);
    return { color, rgb, lab: rgbToLab(rgb) };
  });

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((char) => char + char)
          .join("")
      : clean;
  const value = Number.parseInt(full, 16);
  if (Number.isNaN(value)) return { r: 128, g: 128, b: 128 };
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
}

function linearChannel(value: number): number {
  const channel = value / 255;
  return channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4;
}

/**
 * Convert sRGB to CIE Lab (D65). Lab distances track what people actually
 * see, so skin tones, sky and foliage land on more convincing brick colours
 * than a straight RGB distance does.
 */
export function rgbToLab(rgb: Rgb): Lab {
  const r = linearChannel(rgb.r);
  const g = linearChannel(rgb.g);
  const b = linearChannel(rgb.b);

  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;

  const f = (value: number) =>
    value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116;

  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

function labDistance(a: Lab, b: Lab): number {
  const dl = a.l - b.l;
  const da = a.a - b.a;
  const db = a.b - b.b;
  return dl * dl + da * da + db * db;
}

function nearestColor(rgb: Rgb, allowed: BrickColor[]): BrickColor {
  const lab = rgbToLab(rgb);
  let best: BrickColor = allowed[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of allowed) {
    const candidate = PALETTE_RGB.find((entry) => entry.color === color);
    if (!candidate) continue;
    const d = labDistance(lab, candidate.lab);
    if (d < bestDistance) {
      bestDistance = d;
      best = color;
    }
  }
  return best;
}

function luminance(rgb: Rgb): number {
  return (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
}

/**
 * Area-average the 24×24 browser sample down to the finished stud count.
 * Averaging the overlap area keeps thin features and photo texture alive
 * instead of picking one noisy source pixel per stud.
 */
function resampleGrid(
  grid: ImageGrid,
  targetW: number,
  targetH: number
): Cell[] {
  const cells: Cell[] = [];
  for (let ty = 0; ty < targetH; ty++) {
    const y0 = (ty * grid.h) / targetH;
    const y1 = ((ty + 1) * grid.h) / targetH;
    for (let tx = 0; tx < targetW; tx++) {
      const x0 = (tx * grid.w) / targetW;
      const x1 = ((tx + 1) * grid.w) / targetW;
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      for (let sy = Math.floor(y0); sy < Math.ceil(y1); sy++) {
        const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (wy <= 0) continue;
        for (let sx = Math.floor(x0); sx < Math.ceil(x1); sx++) {
          const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
          if (wx <= 0) continue;
          const area = wx * wy;
          const rgb = hexToRgb(grid.pixels[sy * grid.w + sx]);
          r += rgb.r * area;
          g += rgb.g * area;
          b += rgb.b * area;
          weight += area;
        }
      }
      cells.push({
        x: tx,
        y: ty,
        rgb: {
          r: weight > 0 ? r / weight : 128,
          g: weight > 0 ? g / weight : 128,
          b: weight > 0 ? b / weight : 128,
        },
      });
    }
  }
  return cells;
}

/**
 * Edge-preserving cleanup: average in similar neighbours but leave strong
 * edges alone. This removes JPEG grain and fabric noise without turning a
 * face into mush.
 */
function smoothCells(cells: Cell[], width: number, height: number): Cell[] {
  const labs = cells.map((cell) => rgbToLab(cell.rgb));
  return cells.map((cell, index) => {
    const cx = index % width;
    const cy = Math.floor(index / width);
    let r = cell.rgb.r * 2;
    let g = cell.rgb.g * 2;
    let b = cell.rgb.b * 2;
    let weight = 2;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const neighbour = ny * width + nx;
        // A tight Lab threshold preserves edges and still removes mild grain.
        if (labDistance(labs[index], labs[neighbour]) > 12) continue;
        r += cells[neighbour].rgb.r;
        g += cells[neighbour].rgb.g;
        b += cells[neighbour].rgb.b;
        weight += 1;
      }
    }
    return {
      x: cell.x,
      y: cell.y,
      rgb: { r: r / weight, g: g / weight, b: b / weight },
    };
  });
}

/** Replace one-off speckles with the most common colour around them. */
function cleanOrphans(
  colors: BrickColor[],
  width: number,
  height: number
): BrickColor[] {
  const counts = new Map<BrickColor, number>();
  for (const color of colors) counts.set(color, (counts.get(color) ?? 0) + 1);
  return colors.map((color, index) => {
    if ((counts.get(color) ?? 0) > 1) return color;
    const cx = index % width;
    const cy = Math.floor(index / width);
    const neighbourCounts = new Map<BrickColor, number>();
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const neighbour = colors[ny * width + nx];
        neighbourCounts.set(
          neighbour,
          (neighbourCounts.get(neighbour) ?? 0) + 1
        );
      }
    }
    let dominant: BrickColor | null = null;
    let best = 0;
    for (const [candidate, count] of neighbourCounts) {
      if (count > best) {
        best = count;
        dominant = candidate;
      }
    }
    return dominant ?? color;
  });
}

/**
 * Pick the mosaic palette from the colours the photo actually uses. Rare
 * colours are folded into their nearest kept neighbour, which keeps the
 * parts tray small without washing out the main subject.
 */
function choosePalette(
  colors: BrickColor[],
  cells: Cell[],
  maxColors: number
): BrickColor[] {
  const counts = new Map<BrickColor, number>();
  for (const color of colors) counts.set(color, (counts.get(color) ?? 0) + 1);
  const entries = [...counts.entries()].sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return BRICK_COLOR_KEYS.indexOf(a[0]) - BRICK_COLOR_KEYS.indexOf(b[0]);
  });
  const minimum = Math.max(2, Math.floor(cells.length * 0.015));
  let kept = entries
    .filter(([, count]) => count >= minimum)
    .slice(0, maxColors)
    .map(([color]) => color);
  if (kept.length === 0) kept = [entries[0][0]];
  return kept;
}

/**
 * Choose a restrained set of raised cells. Only bright, contrasty cells are
 * candidates, and at most a fifth of the mosaic rises. Flat graphics stay
 * flat; photos gain a lit, sculpted surface.
 */
function reliefCells(
  cells: Cell[],
  width: number,
  height: number
): Set<number> {
  const lum = cells.map((cell) => luminance(cell.rgb));
  const min = Math.min(...lum);
  const max = Math.max(...lum);
  if (max - min < 0.055) return new Set();

  const at = (x: number, y: number) =>
    lum[
      Math.max(0, Math.min(height - 1, y)) * width +
        Math.max(0, Math.min(width - 1, x))
    ];
  const edges = cells.map((_, index) => {
    const x = index % width;
    const y = Math.floor(index / width);
    const gx =
      -at(x - 1, y - 1) -
      2 * at(x - 1, y) -
      at(x - 1, y + 1) +
      at(x + 1, y - 1) +
      2 * at(x + 1, y) +
      at(x + 1, y + 1);
    const gy =
      -at(x - 1, y - 1) -
      2 * at(x, y - 1) -
      at(x + 1, y - 1) +
      at(x - 1, y + 1) +
      2 * at(x, y + 1) +
      at(x + 1, y + 1);
    return Math.sqrt(gx * gx + gy * gy);
  });
  const maxEdge = Math.max(...edges);
  if (maxEdge < 0.02) return new Set();

  const scored = lum.map((value, index) => ({
    index,
    score: ((value - min) / (max - min)) * 0.7 + (edges[index] / maxEdge) * 0.3,
  }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const limit = Math.max(1, Math.round(cells.length * 0.2));
  const threshold = scored[Math.min(limit, scored.length) - 1].score;
  const raised = new Set<number>();
  for (const entry of scored) {
    if (raised.size >= limit) break;
    if (entry.score < threshold) break;
    if ((lum[entry.index] - min) / (max - min) >= 0.5) {
      raised.add(entry.index);
    }
  }
  return raised;
}

export interface ImageBrickResult {
  bricks: Brick[];
  accent: BrickColor;
  width: number;
  depth: number;
  palette: BrickColor[];
  reliefCount: number;
}

/**
 * Turn an uploaded photo grid into a stud mosaic. The source arrives at up to
 * 24×24; the finished mosaic adapts to 8/10/12 studs for quick, standard and
 * detailed builds. Perceptual palette matching, area downsampling and a
 * selective bas-relief keep small photos recognisable in bricks.
 */
export function generateFromImageGrid(
  grid: ImageGrid,
  options: ImageMosaicOptions = {}
): ImageBrickResult {
  if (
    grid.w < 3 ||
    grid.h < 3 ||
    grid.w > 24 ||
    grid.h > 24 ||
    !Number.isInteger(grid.w) ||
    !Number.isInteger(grid.h)
  ) {
    throw new Error("Image grid must be between 3×3 and 24×24 studs");
  }
  if (grid.pixels.length !== grid.w * grid.h) {
    throw new Error("Image grid pixel count does not match its size");
  }

  const requested = options.targetSize ?? 8;
  if (!Number.isInteger(requested) || requested < 3 || requested > 12) {
    throw new Error("Mosaic size must be between 3 and 12 studs");
  }
  const maxColors = options.maxColors ?? 6;
  if (!Number.isInteger(maxColors) || maxColors < 2 || maxColors > 15) {
    throw new Error("Mosaic palette must allow between 2 and 15 colours");
  }

  // Fit the longest side to the requested stud count, preserve the aspect
  // ratio, and never invent detail the browser did not sample.
  let targetW: number;
  let targetH: number;
  if (grid.w >= grid.h) {
    targetW = Math.min(requested, grid.w);
    targetH = Math.min(
      grid.h,
      Math.max(3, Math.round((targetW * grid.h) / grid.w))
    );
  } else {
    targetH = Math.min(requested, grid.h);
    targetW = Math.min(
      grid.w,
      Math.max(3, Math.round((targetH * grid.w) / grid.h))
    );
  }

  const sampled = smoothCells(
    resampleGrid(grid, targetW, targetH),
    targetW,
    targetH
  );

  // First pass against the full palette, then remove isolated speckles.
  const firstPass = cleanOrphans(
    sampled.map((cell) => nearestColor(cell.rgb, BRICK_COLOR_KEYS)),
    targetW,
    targetH
  );

  const kept = choosePalette(firstPass, sampled, maxColors);
  const colors: BrickColor[] = firstPass.map((color, index) =>
    kept.includes(color)
      ? color
      : nearestColor(sampled[index].rgb, kept)
  );

  // Relief follows the final brick colours, not stray source pixels: a
  // speckle that was cleaned away must not leave a bump behind.
  const brickCells = sampled.map((cell, index) => ({
    ...cell,
    rgb:
      PALETTE_RGB.find((entry) => entry.color === colors[index])?.rgb ??
      cell.rgb,
  }));
  const raised =
    options.relief === false
      ? new Set<number>()
      : reliefCells(brickCells, targetW, targetH);

  const bricks: Brick[] = [];
  const baseBricks: Brick[] = [];
  for (let index = 0; index < sampled.length; index++) {
    const cell = sampled[index];
    const color = colors[index];
    const base: Brick = {
      id: brickId(cell.x, cell.y, 0),
      x: cell.x,
      y: cell.y,
      z: 0,
      color,
    };
    bricks.push(base);
    baseBricks.push(base);
    if (raised.has(index)) {
      bricks.push({
        id: brickId(cell.x, cell.y, 1),
        x: cell.x,
        y: cell.y,
        z: 1,
        color,
      });
    }
  }

  return {
    bricks,
    accent: dominantColor(baseBricks),
    width: targetW,
    depth: targetH,
    palette: kept,
    reliefCount: raised.size,
  };
}

export function imageSetDescription(result: ImageBrickResult): string {
  const parts = buildParts(result.bricks);
  const finish =
    result.reliefCount > 0
      ? "a sculpted bas-relief surface"
      : "a clean, flat finish";
  const colours = parts.length === 1 ? "colour" : "colours";
  return `A ${result.width}×${result.depth} stud photo mosaic with ${parts.length} ${colours} and ${finish}.`;
}
