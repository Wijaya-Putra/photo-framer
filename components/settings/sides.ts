import { FRAME_SIDES, type Side } from "@/lib/frame-plan";

const LABELS: Record<Side, string> = { top: "Top", right: "Right", bottom: "Bottom", left: "Left" };

/** The four Frame sides, for the settings lists. */
export const SIDES = FRAME_SIDES.map((value) => ({ value, label: LABELS[value] }));
