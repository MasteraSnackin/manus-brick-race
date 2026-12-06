export interface PreparedImage {
  grid: { w: number; h: number; pixels: string[] };
  thumbnail: string;
  fileName: string;
}

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const GRID_SIZE = 24;

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b]
    .map((value) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, "0"))
    .join("")}`;
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  size: number
): void {
  const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
  const w = image.naturalWidth * scale;
  const h = image.naturalHeight * scale;
  ctx.drawImage(image, (size - w) / 2, (size - h) / 2, w, h);
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new Error("Use a JPG, PNG or WebP image.");
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new Error("That image is over 8 MB. Try a smaller one.");
  }

  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("We couldn't read that image. Try another file."));
      element.src = url;
    });

    const gridCanvas = document.createElement("canvas");
    gridCanvas.width = GRID_SIZE;
    gridCanvas.height = GRID_SIZE;
    const gridCtx = gridCanvas.getContext("2d", { willReadFrequently: true });
    if (!gridCtx) throw new Error("Your browser blocked canvas processing.");
    gridCtx.imageSmoothingEnabled = true;
    gridCtx.imageSmoothingQuality = "high";
    drawCover(gridCtx, image, GRID_SIZE);
    const data = gridCtx.getImageData(0, 0, GRID_SIZE, GRID_SIZE).data;
    const pixels: string[] = [];
    for (let i = 0; i < data.length; i += 4) {
      pixels.push(toHex(data[i], data[i + 1], data[i + 2]));
    }

    const thumbCanvas = document.createElement("canvas");
    thumbCanvas.width = 360;
    thumbCanvas.height = 360;
    const thumbCtx = thumbCanvas.getContext("2d");
    if (!thumbCtx) throw new Error("Your browser blocked canvas processing.");
    thumbCtx.fillStyle = "#FAF5E9";
    thumbCtx.fillRect(0, 0, 360, 360);
    drawCover(thumbCtx, image, 360);
    const thumbnail = thumbCanvas.toDataURL("image/jpeg", 0.72);
    if (thumbnail.length > 200_000) {
      throw new Error("That image is too detailed to preview. Try a simpler one.");
    }

    return {
      grid: { w: GRID_SIZE, h: GRID_SIZE, pixels },
      thumbnail,
      fileName: file.name,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
