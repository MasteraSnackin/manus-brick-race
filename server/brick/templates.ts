import {
  Brick,
  BrickColor,
  brickId,
  hashString,
} from "../../shared/brick";

const MAX_GRID = 12;

/**
 * Tiny voxel writer. Coordinates are integers: x = width, y = depth,
 * z = height. Later writes overwrite earlier ones, which is how details
 * (windows, eyes, highlights) are painted onto a base shape.
 */
class VoxBuilder {
  private cells = new Map<string, { x: number; y: number; z: number; color: BrickColor }>();

  set(x: number, y: number, z: number, color: BrickColor): void {
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      !Number.isInteger(z) ||
      x < 0 ||
      y < 0 ||
      z < 0 ||
      x >= MAX_GRID ||
      y >= MAX_GRID ||
      z >= MAX_GRID
    ) {
      return;
    }
    this.cells.set(brickId(x, y, z), { x, y, z, color });
  }

  box(
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    color: BrickColor
  ): void {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
        for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) {
          this.set(x, y, z, color);
        }
      }
    }
  }

  disc(cx: number, cy: number, r: number, z: number, color: BrickColor): void {
    const rr = r * r;
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
        const dx = x - cx;
        const dy = y - cy;
        if (dx * dx + dy * dy <= rr) this.set(x, y, z, color);
      }
    }
  }

  ellipsoid(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    color: BrickColor
  ): void {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const dx = (x - cx) / rx;
          const dy = (y - cy) / ry;
          const dz = (z - cz) / rz;
          if (dx * dx + dy * dy + dz * dz <= 1) this.set(x, y, z, color);
        }
      }
    }
  }

  /** Copy the left half onto the right half for a perfectly symmetric build. */
  mirrorX(width: number): void {
    for (const cell of [...this.cells.values()]) {
      if (cell.x < Math.floor(width / 2)) {
        this.set(width - 1 - cell.x, cell.y, cell.z, cell.color);
      }
    }
  }

  build(): Brick[] {
    return [...this.cells.values()]
      .sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x)
      .map((cell) => ({ id: brickId(cell.x, cell.y, cell.z), ...cell }));
  }
}

export interface BrickTemplate {
  key: string;
  label: string;
  aliases: string[];
  title: string;
  description: string;
  build: () => Brick[];
}

function rocket(): Brick[] {
  const b = new VoxBuilder();
  const cx = 3;
  const cy = 3;
  // Four fins first so the body can paint over their inner edge.
  b.box(0, 0, 3, 3, 0, 2, "red");
  b.box(6, 6, 3, 3, 0, 2, "red");
  b.box(3, 3, 0, 0, 0, 2, "red");
  b.box(3, 3, 6, 6, 0, 2, "red");
  for (let z = 0; z <= 4; z++) {
    const radius = z === 4 ? 1.9 : 2.35;
    b.disc(cx, cy, radius, z, z === 2 ? "blue" : "white");
  }
  // Porthole ring and nose cone.
  b.disc(cx, cy, 1.2, 3, "azure");
  b.disc(cx, cy, 1.6, 5, "red");
  b.disc(cx, cy, 1.0, 6, "red");
  b.set(cx, cy, 7, "red");
  // A tiny yellow tip light.
  b.set(cx, cy, 7, "yellow");
  return b.build();
}

function house(): Brick[] {
  const b = new VoxBuilder();
  // Walls
  b.box(0, 6, 0, 0, 0, 3, "tan");
  b.box(0, 6, 6, 6, 0, 3, "tan");
  b.box(0, 0, 1, 5, 0, 3, "tan");
  b.box(6, 6, 1, 5, 0, 3, "tan");
  // Door opening
  b.box(2, 3, 0, 0, 0, 1, "white");
  b.box(2, 3, 0, 0, 0, 1, "brown");
  // Windows
  b.box(1, 1, 0, 0, 2, 2, "azure");
  b.box(5, 5, 0, 0, 2, 2, "azure");
  b.box(0, 0, 2, 2, 2, 2, "azure");
  b.box(0, 0, 4, 4, 2, 2, "azure");
  b.box(6, 6, 2, 2, 2, 2, "azure");
  // Stepped roof
  b.box(0, 6, 0, 6, 4, 4, "red");
  b.box(1, 5, 1, 5, 5, 5, "red");
  b.box(2, 4, 2, 4, 6, 6, "red");
  // Chimney
  b.box(5, 5, 1, 1, 4, 6, "lightGray");
  b.box(5, 5, 1, 1, 6, 6, "darkGray");
  return b.build();
}

function tree(): Brick[] {
  const b = new VoxBuilder();
  // Grass patch
  b.box(2, 4, 2, 4, 0, 0, "green");
  b.box(2, 4, 2, 4, 0, 0, "lime");
  // Trunk
  b.box(3, 4, 3, 4, 0, 2, "brown");
  b.box(3, 4, 3, 4, 0, 0, "brown");
  // Canopy
  b.ellipsoid(3.5, 3.5, 4.8, 3.2, 3.2, 2.4, "green");
  b.ellipsoid(2.4, 2.4, 5.6, 1.7, 1.7, 1.2, "lime");
  b.ellipsoid(4.6, 4.6, 4.2, 1.5, 1.5, 1.1, "lime");
  return b.build();
}

function heart(): Brick[] {
  const b = new VoxBuilder();
  for (let x = 0; x < 9; x++) {
    for (let y = 0; y < 7; y++) {
      const nx = (x - 4) / 3.3;
      const ny = (y - 3) / 2.7;
      const value = Math.pow(nx * nx + ny * ny - 1, 3) - nx * nx * ny * ny * ny;
      if (value <= 0) {
        b.set(x, y, 0, "red");
        b.set(x, y, 1, "red");
      }
    }
  }
  // Highlight glint on the upper-left lobe.
  b.set(1, 2, 1, "white");
  b.set(2, 1, 1, "white");
  b.set(1, 3, 1, "pink");
  b.set(2, 2, 1, "pink");
  return b.build();
}

function duck(): Brick[] {
  const b = new VoxBuilder();
  // Body
  b.ellipsoid(3, 4, 1.3, 2.4, 3.0, 1.4, "yellow");
  // Tail
  b.box(3, 3, 6, 6, 1, 2, "yellow");
  b.set(3, 6, 2, "orange");
  // Head
  b.ellipsoid(3, 1.6, 3.2, 1.7, 1.7, 1.7, "yellow");
  // Beak
  b.box(2, 4, 0, 0, 3, 3, "orange");
  b.set(3, 0, 2, "orange");
  // Eyes
  b.set(2, 0, 4, "black");
  b.set(4, 0, 4, "black");
  // Feet
  b.box(2, 2, 3, 3, 0, 0, "orange");
  b.box(4, 4, 3, 3, 0, 0, "orange");
  return b.build();
}

function robot(): Brick[] {
  const b = new VoxBuilder();
  // Feet and legs
  b.box(0, 2, 3, 3, 0, 0, "darkGray");
  b.box(4, 6, 3, 3, 0, 0, "darkGray");
  b.box(1, 1, 3, 3, 1, 1, "lightGray");
  b.box(5, 5, 3, 3, 1, 1, "lightGray");
  // Body and chest panel
  b.box(1, 5, 2, 4, 2, 4, "blue");
  b.box(3, 3, 2, 2, 3, 3, "yellow");
  // Arms
  b.box(0, 0, 2, 3, 2, 4, "lightGray");
  b.box(6, 6, 2, 3, 2, 4, "lightGray");
  // Head
  b.box(2, 4, 2, 4, 5, 6, "lightGray");
  b.box(2, 2, 2, 2, 6, 6, "red");
  b.box(4, 4, 2, 2, 6, 6, "red");
  b.box(3, 3, 2, 2, 5, 5, "darkGray");
  // Antenna
  b.set(3, 3, 7, "red");
  return b.build();
}

function castle(): Brick[] {
  const b = new VoxBuilder();
  // Curtain wall
  b.box(0, 8, 0, 0, 0, 2, "tan");
  b.box(0, 8, 8, 8, 0, 2, "tan");
  b.box(0, 0, 1, 7, 0, 2, "tan");
  b.box(8, 8, 1, 7, 0, 2, "tan");
  // Gate
  b.box(4, 4, 0, 0, 0, 1, "white");
  b.box(4, 4, 0, 0, 0, 1, "brown");
  // Corner towers
  for (const [x, y] of [
    [0, 0],
    [7, 0],
    [0, 7],
    [7, 7],
  ] as const) {
    b.box(x, x + 1, y, y + 1, 0, 4, "lightGray");
    b.box(x, x, y, y, 5, 5, "lightGray");
    b.box(x + 1, x + 1, y + 1, y + 1, 5, 5, "lightGray");
  }
  // Crenellations along the front wall
  for (const x of [1, 3, 5, 7]) {
    b.box(x, x, 0, 0, 3, 3, "tan");
  }
  // Flags
  b.box(1, 1, 1, 1, 5, 6, "darkGray");
  b.box(2, 2, 1, 1, 6, 6, "red");
  b.box(7, 7, 7, 7, 5, 6, "darkGray");
  b.box(6, 6, 7, 7, 6, 6, "blue");
  return b.build();
}

function flower(): Brick[] {
  const b = new VoxBuilder();
  // Grass base
  b.box(2, 4, 2, 4, 0, 0, "green");
  // Stem
  b.box(3, 3, 3, 3, 0, 3, "green");
  // Leaves
  b.set(2, 3, 1, "lime");
  b.set(1, 3, 1, "lime");
  b.set(4, 3, 2, "lime");
  b.set(5, 3, 2, "lime");
  // Petals
  for (let x = 1; x <= 5; x++) {
    for (let y = 1; y <= 5; y++) {
      const dx = x - 3;
      const dy = y - 3;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.8 && d <= 2.2) {
        b.set(x, y, 4, "pink");
        b.set(x, y, 5, "pink");
      }
    }
  }
  b.box(2, 4, 2, 4, 4, 4, "pink");
  b.box(3, 3, 3, 3, 4, 5, "yellow");
  b.set(3, 3, 6, "yellow");
  return b.build();
}

function car(): Brick[] {
  const b = new VoxBuilder();
  // Wheels
  for (const [x, y] of [
    [1, 1],
    [1, 5],
    [7, 1],
    [7, 5],
  ] as const) {
    b.box(x, x, y, y, 0, 0, "black");
  }
  // Chassis and body
  b.box(0, 8, 1, 5, 1, 1, "red");
  b.box(0, 8, 1, 5, 2, 2, "red");
  // Cabin
  b.box(3, 5, 2, 4, 3, 3, "azure");
  b.box(4, 4, 3, 3, 3, 3, "white");
  // Headlights
  b.set(0, 2, 2, "yellow");
  b.set(0, 4, 2, "yellow");
  // Spoiler
  b.box(8, 8, 1, 5, 3, 3, "darkGray");
  return b.build();
}

function trophy(): Brick[] {
  const b = new VoxBuilder();
  b.box(1, 5, 1, 5, 0, 0, "darkGray");
  b.box(2, 4, 2, 4, 1, 1, "tan");
  b.box(3, 3, 3, 3, 2, 2, "yellow");
  // Cup
  for (let x = 1; x <= 5; x++) {
    for (let y = 1; y <= 5; y++) {
      const edge = x === 1 || x === 5 || y === 1 || y === 5;
      if (edge) {
        b.set(x, y, 3, "yellow");
        b.set(x, y, 4, "yellow");
      }
    }
  }
  b.box(2, 4, 2, 4, 3, 3, "yellow");
  // Handles
  b.set(0, 3, 3, "yellow");
  b.set(6, 3, 3, "yellow");
  b.set(0, 3, 4, "yellow");
  b.set(6, 3, 4, "yellow");
  // Star
  b.set(3, 3, 5, "yellow");
  b.set(2, 3, 5, "orange");
  b.set(4, 3, 5, "orange");
  return b.build();
}

function cat(): Brick[] {
  const b = new VoxBuilder();
  // Body
  b.box(2, 4, 1, 5, 0, 1, "orange");
  // White chest and feet
  b.box(2, 4, 1, 1, 0, 0, "white");
  b.box(2, 4, 1, 2, 1, 1, "white");
  // Head
  b.box(2, 4, 0, 2, 2, 3, "orange");
  // Ears
  b.set(2, 0, 4, "orange");
  b.set(4, 0, 4, "orange");
  // Face
  b.set(2, 0, 3, "black");
  b.set(4, 0, 3, "black");
  b.set(3, 0, 2, "pink");
  b.set(3, 1, 2, "white");
  // Tail
  b.box(3, 3, 6, 6, 0, 2, "orange");
  b.set(2, 6, 2, "orange");
  return b.build();
}

function mountain(): Brick[] {
  const b = new VoxBuilder();
  const levels: Array<[number, BrickColor]> = [
    [4.2, "tan"],
    [3.6, "brown"],
    [3.0, "tan"],
    [2.4, "lightGray"],
    [1.7, "white"],
    [1.0, "white"],
  ];
  levels.forEach(([radius, color], z) => {
    b.disc(4, 4, radius, z, color);
  });
  // Rocky ridges
  b.box(2, 2, 4, 5, 1, 1, "brown");
  b.box(6, 6, 3, 4, 2, 2, "brown");
  b.set(4, 4, 6, "red");
  return b.build();
}

export const BRICK_TEMPLATES: BrickTemplate[] = [
  {
    key: "rocket",
    label: "rocket",
    aliases: ["rocket", "space", "spaceship", "ship", "orbit", "astronaut", "launch"],
    title: "Orbit Rocket",
    description: "A white and red rocket with cobalt fins, a round porthole and a yellow tip light.",
    build: rocket,
  },
  {
    key: "house",
    label: "house",
    aliases: ["house", "home", "cottage", "cabin", "building"],
    title: "Sunny Cottage",
    description: "A sand-coloured cottage with a stepped red roof, blue windows and a little chimney.",
    build: house,
  },
  {
    key: "tree",
    label: "tree",
    aliases: ["tree", "forest", "wood", "oak", "plant"],
    title: "Shade Tree",
    description: "A chunky tree with a brown trunk, a round green canopy and lime leaf highlights.",
    build: tree,
  },
  {
    key: "heart",
    label: "heart",
    aliases: ["heart", "love", "valentine", "romance"],
    title: "Pocket Heart",
    description: "A two-layer red heart with a small white glint on the shoulder.",
    build: heart,
  },
  {
    key: "duck",
    label: "duck",
    aliases: ["duck", "bird", "pond", "goose", "chicken"],
    title: "Pond Duck",
    description: "A round yellow duck with an orange beak and feet and bright black eyes.",
    build: duck,
  },
  {
    key: "robot",
    label: "robot",
    aliases: ["robot", "bot", "android", "machine", "mech"],
    title: "Desk Robot",
    description: "A friendly blue robot with grey limbs, red eyes and a tiny antenna.",
    build: robot,
  },
  {
    key: "castle",
    label: "castle",
    aliases: ["castle", "fort", "fortress", "tower", "kingdom"],
    title: "Sand Castle",
    description: "A four-tower castle with crenellations, a gate and two fluttering flags.",
    build: castle,
  },
  {
    key: "flower",
    label: "flower",
    aliases: ["flower", "bloom", "tulip", "daisy", "garden"],
    title: "Window Flower",
    description: "A tall green stem with leaves and a double ring of bubblegum petals.",
    build: flower,
  },
  {
    key: "car",
    label: "car",
    aliases: ["car", "race", "racing", "vehicle", "truck", "speedster"],
    title: "Little Racer",
    description: "A low red racer with an azure cabin, black wheels and a rear spoiler.",
    build: car,
  },
  {
    key: "trophy",
    label: "trophy",
    aliases: ["trophy", "cup", "winner", "champion", "prize", "gold"],
    title: "Golden Trophy",
    description: "A golden cup on a grey plinth, with handles and a little star on top.",
    build: trophy,
  },
  {
    key: "cat",
    label: "cat",
    aliases: ["cat", "kitten", "pet", "kitty", "tiger"],
    title: "Alley Cat",
    description: "A lounging orange cat with pointed ears, a white chest and a curling tail.",
    build: cat,
  },
  {
    key: "mountain",
    label: "mountain",
    aliases: ["mountain", "peak", "alps", "hill", "summit", "snow"],
    title: "Snow Peak",
    description: "A stepped mountain with tan foothills, a snowy cap and a small summit flag.",
    build: mountain,
  },
];

export function findTemplate(prompt: string): BrickTemplate | null {
  const normalized = prompt.toLowerCase();
  for (const template of BRICK_TEMPLATES) {
    if (template.aliases.some((alias) => normalized.includes(alias))) {
      return template;
    }
  }
  return null;
}

export function pickTemplate(prompt: string): BrickTemplate {
  const matched = findTemplate(prompt);
  if (matched) return matched;
  // Unknown prompts still get a deterministic, demo-safe build.
  const index = hashString(prompt.trim().toLowerCase() || "brick") % BRICK_TEMPLATES.length;
  return BRICK_TEMPLATES[index];
}

export function buildTemplate(template: BrickTemplate): Brick[] {
  return template.build();
}
