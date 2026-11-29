"use client";

import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TEXT_SIZES, atBase, pxAtBase } from "@/lib/frame-plan";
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
        value={String(pxAtBase(value))}
        onValueChange={(next) => {
          if (next) onChange(atBase(Number(next)));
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
