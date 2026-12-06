export interface ResultCardInput {
  title: string;
  playerName: string;
  timeMs: number;
  stars: number;
  misses: number;
  steps: number;
  pieces: number;
  roomCode?: string;
  inviteUrl?: string | null;
  journey: boolean;
  ghostTimeMs?: number | null;
}

const INK = "#17171F";
const PAPER = "#FBF6EA";
const CREAM = "#F2E7CF";
const COBALT = "#1F4FD8";
const SUN = "#FFC93C";
const BRICK = "#E4472E";
const GRASS = "#2F9E5B";
const BRICK_COLORS = [BRICK, COBALT, GRASS, SUN, "#F25F9C", "#F08A2C"];

function formatTime(ms: number): string {
  const total = Math.max(0, ms) / 1000;
  const minutes = Math.floor(total / 60);
  const seconds = total - minutes * 60;
  return minutes > 0
    ? `${minutes}:${seconds.toFixed(2).padStart(5, "0")}`
    : seconds.toFixed(2);
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  filled: boolean
) {
  ctx.beginPath();
  for (let index = 0; index < 10; index += 1) {
    const angle = (Math.PI / 5) * index - Math.PI / 2;
    const r = index % 2 === 0 ? radius : radius * 0.45;
    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? SUN : CREAM;
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function drawBrick(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  color: string
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(0, 10, width, height, 8);
  ctx.fill();
  ctx.stroke();
  const studs = Math.max(1, Math.round(width / 46));
  const studWidth = width / studs;
  for (let index = 0; index < studs; index += 1) {
    ctx.beginPath();
    ctx.roundRect(index * studWidth + 7, 0, studWidth - 14, 18, 6);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function renderResultCard(input: ResultCardInput): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas isn't available in this browser.");

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 0, canvas.width, 22);
  ctx.fillRect(0, canvas.height - 22, canvas.width, 22);
  ctx.fillRect(0, 0, 22, canvas.height);
  ctx.fillRect(canvas.width - 22, 0, 22, canvas.height);

  ctx.fillStyle = INK;
  ctx.font = '700 28px "DM Sans", system-ui, sans-serif';
  ctx.fillText("MANUS BRICK RACE", 74, 102);
  ctx.fillStyle = COBALT;
  ctx.beginPath();
  ctx.roundRect(74, 124, 110, 10, 5);
  ctx.fill();

  ctx.fillStyle = INK;
  ctx.font = '800 68px "DM Sans", system-ui, sans-serif';
  const titleLines = wrapText(ctx, input.title, input.inviteUrl ? 740 : 820).slice(0, 2);
  let titleY = 230;
  for (const line of titleLines) {
    ctx.fillText(line, 74, titleY);
    titleY += 76;
  }

  ctx.fillStyle = "#5B5B66";
  ctx.font = '600 30px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`Built by ${input.playerName || "a brick builder"}`, 74, titleY + 8);

  const cardY = titleY + 54;
  ctx.fillStyle = CREAM;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(74, cardY, 932, 380, 28);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#5B5B66";
  ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(input.journey ? "JOURNEY FINISH" : "FINISH TIME", 112, cardY + 58);

  ctx.fillStyle = input.journey ? GRASS : INK;
  ctx.font = '800 112px "DM Sans", system-ui, sans-serif';
  ctx.fillText(input.journey ? "NO CLOCK" : formatTime(input.timeMs), 108, cardY + 178);

  ctx.fillStyle = "#5B5B66";
  ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(input.journey ? "BUILD QUALITY" : "ACCURACY", 112, cardY + 250);

  for (let index = 0; index < 3; index += 1) {
    drawStar(ctx, 128 + index * 86, cardY + 312, 36, index < input.stars);
  }

  ctx.fillStyle = INK;
  ctx.font = '700 26px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`${input.misses} ${input.misses === 1 ? "miss" : "misses"}`, 590, cardY + 300);
  if (input.ghostTimeMs) {
    const delta = input.timeMs - input.ghostTimeMs;
    ctx.fillStyle = delta <= 0 ? GRASS : "#5B5B66";
    ctx.font = '700 24px "DM Sans", system-ui, sans-serif';
    ctx.fillText(
      delta <= 0 ? `Beat the ghost by ${formatTime(Math.abs(delta))}s` : `Ghost won by ${formatTime(delta)}s`,
      590,
      cardY + 342
    );
  }

  const statY = cardY + 424;
  const statWidth = 288;
  const stats = [
    { label: "STEPS", value: String(input.steps) },
    { label: "PIECES", value: String(input.pieces) },
    { label: "MISSES", value: String(input.misses) },
  ];
  stats.forEach((stat, index) => {
    const x = 74 + index * (statWidth + 34);
    ctx.fillStyle = "#FFFFFF";
    ctx.strokeStyle = "rgba(23,23,31,0.18)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x, statY, statWidth, 150, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = '800 54px "DM Sans", system-ui, sans-serif';
    ctx.fillText(stat.value, x + 28, statY + 82);
    ctx.fillStyle = "#5B5B66";
    ctx.font = '700 20px "DM Sans", system-ui, sans-serif';
    ctx.fillText(stat.label, x + 28, statY + 120);
  });

  const brickY = 1180;
  for (let index = 0; index < 6; index += 1) {
    drawBrick(ctx, 74 + index * 156, brickY, 132, 54, BRICK_COLORS[index % BRICK_COLORS.length]);
  }

  ctx.fillStyle = INK;
  ctx.font = '700 26px "DM Sans", system-ui, sans-serif';
  const footer = input.roomCode
    ? `ROOM ${input.roomCode} · ${input.inviteUrl ? "SCAN TO JOIN" : "RACE YOUR FRIENDS"}`
    : "A PRIVATE BUILD FOR FRIENDS";
  ctx.fillText(footer, 74, 1310);
  ctx.fillStyle = "#5B5B66";
  ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = "right";
  ctx.fillText("one brick at a time", 1006, 1310);
  ctx.textAlign = "left";

  return canvas;
}

async function drawInviteQr(canvas: HTMLCanvasElement, inviteUrl: string): Promise<void> {
  const { toCanvas } = await import("qrcode");
  const qrCanvas = document.createElement("canvas");
  await toCanvas(qrCanvas, inviteUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 150,
    color: { dark: INK, light: PAPER },
  });
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = PAPER;
  ctx.fillRect(844, 58, 184, 210);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(850, 64, 172, 172, 14);
  ctx.stroke();
  ctx.drawImage(qrCanvas, 861, 75, 150, 150);
  ctx.fillStyle = INK;
  ctx.font = '800 19px "DM Sans", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("SCAN TO JOIN", 936, 256);
  ctx.textAlign = "left";
}

function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "result";
}

export async function resultCardBlob(input: ResultCardInput): Promise<Blob> {
  const canvas = renderResultCard(input);
  if (input.inviteUrl) {
    try {
      await drawInviteQr(canvas, input.inviteUrl);
    } catch (error) {
      console.warn("[resultCard] Could not draw invite QR", error);
    }
  }
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => {
      if (value) resolve(value);
      else reject(new Error("Couldn't draw the result card."));
    }, "image/png");
  });
}

function saveBlob(blob: Blob, title: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `brick-race-${slugify(title)}.png`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadResultCard(input: ResultCardInput): Promise<void> {
  saveBlob(await resultCardBlob(input), input.title);
}

export async function shareResultCard(input: ResultCardInput): Promise<"shared" | "downloaded"> {
  const blob = await resultCardBlob(input);
  const file = new File([blob], `brick-race-${slugify(input.title)}.png`, { type: "image/png" });
  const text = input.journey
    ? `${input.title}: journey complete with ${input.stars} stars.`
    : `${input.title}: ${formatTime(input.timeMs)} with ${input.stars} stars and ${input.misses} ${
        input.misses === 1 ? "miss" : "misses"
      }.`;
  if (typeof navigator.share === "function" && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      title: "Manus Brick Race",
      text,
      files: [file],
      ...(input.inviteUrl ? { url: input.inviteUrl } : {}),
    });
    return "shared";
  }
  saveBlob(blob, input.title);
  return "downloaded";
}
