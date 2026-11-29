// Batch rules with no browser APIs. See GLOSSARY.md for Batch and Selected Photo.
import type { CaptionEdits, Rotation } from "./frame-plan";

export const MAX_BATCH_SIZE = 20;

/** Splits newly picked Photos into the ones that fit in a Batch of `batchSize` Photos and a count of the rest. */
export function fitToBatch<T>(picked: readonly T[], batchSize: number) {
  const accepted = picked.slice(0, Math.max(0, MAX_BATCH_SIZE - batchSize));
  return { accepted, rejectedCount: picked.length - accepted.length };
}

/** HEIC and HEIF Photos: most browsers cannot decode them. */
export const isHeic = (file: { name: string; type: string }) =>
  /^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name);

/** The Selected Photo after `removed` leaves the Batch: the same one, else the next, else the previous. */
export function selectionAfterRemove(ids: readonly string[], removed: string, selected: string | null): string | null {
  if (selected !== removed) return selected;
  const index = ids.indexOf(removed);
  return ids[index + 1] ?? ids[index - 1] ?? null;
}

/** The Batch with only Photo `id` turned 90° right (`by` 90) or left (`by` -90). */
export function rotatePhoto<T extends { id: string; rotation: Rotation }>(batch: readonly T[], id: string, by: -90 | 90): T[] {
  return batch.map((p) => (p.id === id ? { ...p, rotation: ((p.rotation + by + 360) % 360) as Rotation } : p));
}

/** The Batch with only Photo `id`'s Caption edits changed. An `undefined` line returns to the EXIF text. */
export function editCaption<T extends { id: string; captionEdits: CaptionEdits }>(batch: readonly T[], id: string, change: CaptionEdits): T[] {
  return batch.map((p) => (p.id === id ? { ...p, captionEdits: { ...p.captionEdits, ...change } } : p));
}

/** The user's Location and Shot Date for one Postcard. A missing one comes from the EXIF data; typed text shows as typed. */
export interface PostcardEdits {
  location?: string;
  shotDate?: string;
}

/** The Batch with only Photo `id`'s Location or Shot Date changed. */
export function editPostcard<T extends { id: string; postcardEdits: PostcardEdits }>(batch: readonly T[], id: string, change: PostcardEdits): T[] {
  return batch.map((p) => (p.id === id ? { ...p, postcardEdits: { ...p.postcardEdits, ...change } } : p));
}
