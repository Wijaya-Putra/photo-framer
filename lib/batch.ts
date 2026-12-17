// Batch rules with no browser APIs. See GLOSSARY.md for Batch and Selected Photo.
import type { Rotation } from "./frame-plan";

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

/** A Photo's Text Edits: the text for a Text Block, by Text Block id, in place of the Batch text. */
type Edited = { id: string; textEdits: Record<string, string> };

const without = (edits: Record<string, string>, blockId: string) => Object.fromEntries(Object.entries(edits).filter(([id]) => id !== blockId));

/** The Batch with a Text Edit on Photo `id` only. An empty text is kept: it hides the Text Block for that Photo. */
export function setTextEdit<T extends Edited>(batch: readonly T[], id: string, blockId: string, text: string): T[] {
  return batch.map((p) => (p.id === id ? { ...p, textEdits: { ...p.textEdits, [blockId]: text } } : p));
}

/** Reset: the Batch with the Text Edit of one Text Block on Photo `id` removed. */
export function resetTextEdit<T extends Edited>(batch: readonly T[], id: string, blockId: string): T[] {
  return batch.map((p) => {
    if (p.id !== id) return p;
    return { ...p, textEdits: without(p.textEdits, blockId) };
  });
}

/** The Batch without the Text Edits of a deleted Text Block. */
export function dropTextEdits<T extends Edited>(batch: readonly T[], blockId: string): T[] {
  return batch.map((p) => {
    if (!(blockId in p.textEdits)) return p;
    return { ...p, textEdits: without(p.textEdits, blockId) };
  });
}

/** The Text Blocks as one Photo shows them: each Text Edit in place of the Batch text. Keyed by id, so a move or restyle keeps it. */
export function blocksWithEdits<B extends { id: string; text: string }>(blocks: B[], edits: Record<string, string>): B[] {
  if (Object.keys(edits).length === 0) return blocks;
  return blocks.map((b) => (b.id in edits ? { ...b, text: edits[b.id] } : b));
}
