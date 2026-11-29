"use client";

import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BASE_WIDTH } from "@/lib/frame-plan";

/** Text sizes in px at a 1080 px wide Framed Photo. The size scales with the Download Width. */
export const TEXT_SIZES = [12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40];
const ITEMS = TEXT_SIZES.map((px) => ({ value: String(px), label: `${px} px` }));

interface SizeSelectProps {
  label: string;
  /** A fraction of the output width, as in FrameSettings. */
  value: number;
  onChange: (value: number) => void;
}

/** A text size dropdown with the px items of TEXT_SIZES. */
export function SizeSelect({ label, value, onChange }: SizeSelectProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select
        items={ITEMS}
        value={String(Math.round(value * BASE_WIDTH))}
        onValueChange={(next) => {
          if (next) onChange(Number(next) / BASE_WIDTH);
        }}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ITEMS.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
