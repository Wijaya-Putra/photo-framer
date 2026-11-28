"use client";

import { useId } from "react";
import { Slider } from "@/components/ui/slider";
import { Field, FieldLabel } from "@/components/ui/field";

interface SizeSliderProps {
  label: string;
  /** A fraction of the output width, as in FrameSettings. */
  value: number;
  /** Largest value, as a fraction of the output width. */
  max: number;
  onChange: (value: number) => void;
}

/** A Frame or Caption size, set in percent of the output width (shown with one decimal). */
export function SizeSlider({ label, value, max, onChange }: SizeSliderProps) {
  const id = useId();
  const percent = Math.round(value * 1000) / 10;
  return (
    <Field>
      <div className="flex items-center justify-between">
        <FieldLabel id={id}>{label}</FieldLabel>
        <span className="text-sm tabular-nums text-muted-foreground">{percent.toFixed(1)}%</span>
      </div>
      <Slider
        aria-labelledby={id}
        min={0}
        max={max * 100}
        step={0.1}
        // An array value: with a plain number the shadcn Slider falls back to [min, max] and renders two thumbs.
        value={[percent]}
        onValueChange={(next) => onChange((Array.isArray(next) ? next[0] : next) / 100)}
      />
    </Field>
  );
}
