// Web Worker: decodes the Photo and draws a Frame Plan off the main thread (ADR 0001).
// No layout or Caption rules here; they all live in the Frame Plan.
import { planFrame, type FramePlan, type PlanInput } from "./frame-plan";
import { facesForText, type FontFaceSource } from "./font-faces";
import { palette } from "./palette";

/** `fontFaces` are the @font-face rules of the Font, read from the page (see font-faces.ts). */
export type RenderRequest = Omit<PlanInput, "photo"> & { id: number; file: File; fontFaces: FontFaceSource[] };
/** `width` and `reduced` come from the Frame Plan, so the page can say when the canvas limit made the download smaller. */
export type RenderResult = { blob: Blob; width: number; reduced: boolean };
export type RenderResponse = ({ id: number } & RenderResult) | { id: number; error: string };

// Structured clone gives a new File object per message, so compare by content identity.
const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

// Keeps only the Selected Photo decoded (about 4 bytes per pixel), so a Batch costs no more memory than one Photo.
// shortcut: a click on another thumbnail decodes again; cache two or three if switching feels slow.
let cached: { key: string; bitmap: ImageBitmap } | null = null;

async function decode(file: File): Promise<ImageBitmap> {
  const key = fileKey(file);
  if (cached?.key === key) return cached.bitmap;
  cached?.bitmap.close();
  cached = null;
  // "from-image" applies the EXIF orientation, so the Photo starts upright.
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  cached = { key, bitmap };
  return bitmap;
}

// A worker has its own font set; the page fonts are not in it.
const workerFonts = (self as unknown as { fonts: FontFaceSet }).fonts;
// One load per font file, kept for the life of the worker.
const fontLoads = new Map<string, Promise<unknown>>();

/**
 * Loads the faces the Caption text needs, so the first draw never uses a fallback font. Returns the family.
 * A character that no face covers (Japanese in the Script font, say) still draws in the generic sans-serif.
 */
async function loadFont(fontFaces: FontFaceSource[], text: string): Promise<string> {
  if (!text) return fontFaces[0]?.family ?? "sans-serif";
  // Fail loudly: a Framed Photo in a silent fallback font would not match what the user picked.
  if (!fontFaces.length) throw new Error("The Font is not in the page stylesheet.");
  await Promise.all(
    facesForText(fontFaces, text).map((f) => {
      const key = `${f.family}|${f.source}|${f.weight}|${f.style}`;
      let load = fontLoads.get(key);
      if (!load) {
        const face = new FontFace(f.family, f.source, { weight: f.weight, style: f.style, unicodeRange: f.unicodeRange });
        workerFonts.add(face);
        // Forget a failed load, so the next render tries again.
        load = face.load().catch((error) => {
          fontLoads.delete(key);
          workerFonts.delete(face);
          throw error;
        });
        fontLoads.set(key, load);
      }
      return load;
    }),
  );
  return fontFaces[0].family;
}

const font = (family: string, bold: boolean, size: number) =>
  `${bold ? "bold " : ""}${size}px "${family}", sans-serif`;

function draw(plan: FramePlan, bitmap: ImageBitmap, family: string): OffscreenCanvas {
  const canvas = new OffscreenCanvas(plan.width, plan.height);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = plan.frameColor;
  ctx.fillRect(0, 0, plan.width, plan.height);

  ctx.imageSmoothingQuality = "high";
  const { source: s, photo: p, rotation } = plan;
  // Turn about the centre of the Photo area; a quarter turn draws the source with its sides swapped.
  const [w, h] = rotation % 180 ? [p.height, p.width] : [p.width, p.height];
  ctx.save();
  ctx.translate(p.x + p.width / 2, p.y + p.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(bitmap, s.x, s.y, s.width, s.height, -w / 2, -h / 2, w, h);
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const line of plan.lines) {
    ctx.fillStyle = line.color;
    ctx.font = font(family, false, line.fontSize);
    const prefixWidth = ctx.measureText(line.prefix).width;
    ctx.font = font(family, line.bold, line.fontSize);
    const textWidth = ctx.measureText(line.text).width;
    const x = (plan.width - prefixWidth - textWidth) / 2;

    ctx.font = font(family, false, line.fontSize);
    ctx.fillText(line.prefix, x, line.y);
    ctx.font = font(family, line.bold, line.fontSize);
    ctx.fillText(line.text, x + prefixWidth, line.y);
  }

  // Postcard: each line turns 90° clockwise about its start, so the tops of its letters face the right edge.
  ctx.textBaseline = "top";
  for (const line of plan.verticalLines) {
    ctx.save();
    ctx.translate(line.x, line.y);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = line.color;
    ctx.font = font(family, line.bold, line.fontSize);
    ctx.fillText(line.text, 0, 0, line.maxLength);
    ctx.restore();
  }
  for (const swatch of plan.swatches) {
    ctx.fillStyle = swatch.color;
    ctx.fillRect(swatch.x, swatch.y, swatch.size, swatch.size);
  }
  return canvas;
}

/** The Palette of the cropped Photo, from a small copy: the colour shares do not need every pixel. */
function paletteOf(bitmap: ImageBitmap, source: FramePlan["source"]): string[] {
  const SAMPLE = 64;
  const ctx = new OffscreenCanvas(SAMPLE, SAMPLE).getContext("2d", { willReadFrequently: true })!;
  // The Rotation does not change the colours, so the sample skips it.
  ctx.drawImage(bitmap, source.x, source.y, source.width, source.height, 0, 0, SAMPLE, SAMPLE);
  return palette(ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);
}

// One job at a time: a job that starts during another's await would close the bitmap that job still draws.
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<RenderRequest>) => {
  queue = queue.then(() => render(event.data));
};

async function render(request: RenderRequest) {
  const { id, file, fontFaces, ...rest } = request;
  let response: RenderResponse;
  try {
    const bitmap = await decode(file);
    const input = { ...rest, photo: { width: bitmap.width, height: bitmap.height } };
    let plan = planFrame(input);
    // The Palette needs the crop from the plan; the crop does not depend on the Palette, so a second plan places it.
    if (rest.settings.layout === "postcard") plan = planFrame({ ...input, palette: paletteOf(bitmap, plan.source) });
    // Canvas export writes no EXIF data, so no GPS location leaks.
    const text = [...plan.lines.map((l) => l.prefix + l.text), ...plan.verticalLines.map((l) => l.text)].join("");
    const family = await loadFont(fontFaces, text);
    const blob = await draw(plan, bitmap, family).convertToBlob({ type: "image/jpeg", quality: 0.92 });
    response = { id, blob, width: plan.width, reduced: plan.reduced };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
}
