import type { Side } from "@/lib/frame-plan";

/** The four Frame sides, for the settings lists. */
export const SIDES: { value: Side; label: string }[] = [
  { value: "top", label: "Top" },
  { value: "right", label: "Right" },
  { value: "bottom", label: "Bottom" },
  { value: "left", label: "Left" },
];
