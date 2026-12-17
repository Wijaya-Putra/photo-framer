import { DEFAULT_SETTINGS, atBase, layoutPreset, type FrameSettings, type PaletteItem, type TextBlock } from "./frame-plan";

/** `text` with `insert` in place of the selection start..end, and where the cursor goes after. */
export function insertAtCursor(text: string, start: number, end: number, insert: string) {
  return { text: text.slice(0, start) + insert + text.slice(end), cursor: start + insert.length };
}

/** The Text Blocks with one more: a small line at the bottom, with an id no other Text Block has. */
export function addTextBlock(blocks: readonly TextBlock[]): TextBlock[] {
  let n = blocks.length + 1;
  while (blocks.some((b) => b.id === `text-${n}`)) n++;
  const added: TextBlock = {
    id: `text-${n}`,
    side: "bottom",
    inset: atBase(8),
    margin: 0,
    align: "center",
    text: "New text",
    font: "sans",
    size: atBase(16),
    color: "auto",
    weight: "regular",
    rotation: 0,
  };
  return [...blocks, added];
}

/** A Palette at the bottom right of the bottom Frame side, small enough for any Layout. */
export const addPalette = (): PaletteItem => ({ side: "bottom", inset: atBase(8), margin: atBase(26), align: "end", size: atBase(24) });

/** Every shared setting back to its default. The Text Blocks, the Frame sides and the Palette come from the current Layout. */
export function resetSettings(current: Pick<FrameSettings, "layout">): FrameSettings {
  return { ...DEFAULT_SETTINGS, ...layoutPreset(current.layout) };
}
