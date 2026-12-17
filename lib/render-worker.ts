// Web Worker: decodes the Photo and draws a Frame Plan off the main thread (ADR 0001).
// No layout or Text Block rules here; they all live in the Frame Plan.
import { planFrame, type FramePlan, type MeasureText, type PlanInput } from "./frame-plan";
import { facesForText, type FontFaceSource } from "./font-faces";
import { palette } from "./palette";

/** `fontFaces` are the @font-face rules of each Font the Text Blocks use, read from the page (see font-faces.ts). */
export type RenderRequest = Omit<PlanInput, "photo" | "measure"> & {
  id: number;
  file: File;
  fontFaces: Record<string, FontFaceSource[]>;
};
/** `width` and `reduced` come from the Frame Plan, so the page can say when the canvas limit made the download smaller. `plan` gives the page the places of the Text Blocks. */
export type RenderResult = { blob: Blob; width: number; reduced: boolean; plan: FramePlan };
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
 * Loads the faces the text of one Font needs, so the first draw never uses a fallback font. Returns the family.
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

/** Loads the faces of every Font the plan uses, and returns the family of each. */
async function loadFonts(plan: FramePlan, fontFaces: RenderRequest["fontFaces"]): Promise<Record<string, string>> {
  const textOf: Record<string, string> = {};
  for (const b of plan.textBlocks) textOf[b.font] = (textOf[b.font] ?? "") + b.runs.map((r) => r.text).join("");
  const families: Record<string, string> = {};
  await Promise.all(
    Object.entries(textOf).map(async ([key, text]) => {
      families[key] = await loadFont(fontFaces[key] ?? [], text);
    }),
  );
  return families;
}

function draw(plan: FramePlan, bitmap: ImageBitmap, families: Record<string, string>): OffscreenCanvas {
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
  for (const block of plan.textBlocks) {
    // Turn about the start of the baseline, then draw the runs one after the other.
    ctx.save();
    ctx.translate(block.origin.x, block.origin.y);
    ctx.rotate((block.rotation * Math.PI) / 180);
    ctx.fillStyle = block.color;
    let x = 0;
    for (const run of block.runs) {
      ctx.font = font(families[block.font], run.bold, block.size);
      ctx.fillText(run.text, x, 0);
      x += ctx.measureText(run.text).width;
    }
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
    // The first plan finds the crop (for the Palette) and the Fonts. A measure of 0 keeps every Text Block that fits its side across.
    const first = planFrame({ ...input, measure: () => 0 });
    const families = await loadFonts(first, fontFaces);
    // The Palette needs the crop from the plan; the crop does not depend on the Palette, so the second plan places it.
    const colors = rest.settings.palette ? paletteOf(bitmap, first.source) : undefined;
    const scratch = new OffscreenCanvas(1, 1).getContext("2d")!;
    const measure: MeasureText = (run, key, size) => {
      scratch.font = font(families[key] ?? "sans-serif", run.bold, size);
      return scratch.measureText(run.text).width;
    };
    // Canvas export writes no EXIF data, so no GPS location leaks.
    const plan = planFrame({ ...input, palette: colors, measure });
    const blob = await draw(plan, bitmap, families).convertToBlob({ type: "image/jpeg", quality: 0.92 });
    response = { id, blob, width: plan.width, reduced: plan.reduced, plan };
  } catch (error) {
    response = { id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
}
