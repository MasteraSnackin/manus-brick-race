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

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const PALETTE_RGB: Array<{ color: BrickColor; rgb: Rgb }> = BRICK_COLOR_KEYS.map(
  (color) => ({ color, rgb: hexToRgb(BRICK_PALETTE[color].hex) })
);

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

function distance(a: Rgb, b: Rgb): number {
  // Weighted to favour perceived brightness, so photos keep their contrast.
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
}

function nearestColor(rgb: Rgb, allowed: BrickColor[]): BrickColor {
  let best: BrickColor = allowed[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const color of allowed) {
    const candidate = PALETTE_RGB.find((entry) => entry.color === color);
    if (!candidate) continue;
    const d = distance(rgb, candidate.rgb);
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

export interface ImageBrickResult {
  bricks: Brick[];
  accent: BrickColor;
  width: number;
  depth: number;
  palette: BrickColor[];
}

/**
 * Turn a small RGB grid into a stud mosaic with a gentle bas-relief:
 * brighter pixels rise one extra layer, which catches the light and makes
 * the 3D preview read as a sculpture instead of a flat picture.
 */
export function generateFromImageGrid(grid: ImageGrid): ImageBrickResult {
  if (grid.w < 3 || grid.h < 3 || grid.w > 12 || grid.h > 12) {
    throw new Error("Image grid must be between 3×3 and 12×12 studs");
  }
  if (grid.pixels.length !== grid.w * grid.h) {
    throw new Error("Image grid pixel count does not match its size");
  }

  const cells: Array<{ x: number; y: number; rgb: Rgb }> = [];
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const hex = grid.pixels[y * grid.w + x];
      cells.push({ x, y, rgb: hexToRgb(hex) });
    }
  }

  // First pass: quantize every pixel against the full palette.
  const firstPass = cells.map((cell) => ({
    ...cell,
    color: nearestColor(cell.rgb, BRICK_COLOR_KEYS),
  }));

  // Keep the six strongest colors so the parts list stays readable.
  const counts = new Map<BrickColor, number>();
  for (const cell of firstPass) {
    counts.set(cell.color, (counts.get(cell.color) ?? 0) + 1);
  }
  const kept = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([color]) => color);

  const bricks: Brick[] = [];
  for (const cell of firstPass) {
    const color = kept.includes(cell.color)
      ? cell.color
      : nearestColor(cell.rgb, kept);
    bricks.push({
      id: brickId(cell.x, cell.y, 0),
      x: cell.x,
      y: cell.y,
      z: 0,
      color,
    });
    if (luminance(cell.rgb) > 0.62) {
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
    accent: dominantColor(bricks),
    width: grid.w,
    depth: grid.h,
    palette: kept,
  };
}

export function imageSetDescription(result: ImageBrickResult): string {
  const parts = buildParts(result.bricks);
  return `A ${result.width}×${result.depth} stud photo mosaic with ${parts.length} colours and a raised, bas-relief surface.`;
}
