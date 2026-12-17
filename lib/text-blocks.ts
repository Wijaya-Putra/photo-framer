import { DEFAULT_SETTINGS, layoutPreset, type FrameSettings } from "./frame-plan";

/** `text` with `insert` in place of the selection start..end, and where the cursor goes after. */
export function insertAtCursor(text: string, start: number, end: number, insert: string) {
  return { text: text.slice(0, start) + insert + text.slice(end), cursor: start + insert.length };
}

/** Every shared setting back to its default. The Text Blocks, the Frame sides and the Palette come from the current Layout. */
export function resetSettings(current: Pick<FrameSettings, "layout">): FrameSettings {
  return { ...DEFAULT_SETTINGS, ...layoutPreset(current.layout) };
}
