import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ORIGINAL, parseRatio } from "@/lib/frame-plan";

const CUSTOM = "custom";
const ASPECT_RATIOS = [
  { value: ORIGINAL, label: "Original (no crop)" },
  { value: "1:1", label: "Square (1:1)" },
  { value: "4:5", label: "Portrait (4:5)" },
  { value: "3:4", label: "Portrait (3:4)" },
  { value: "2:3", label: "Portrait (2:3)" },
  { value: "9:16", label: "Story (9:16)" },
  { value: "4:3", label: "Landscape (4:3)" },
  { value: "3:2", label: "Landscape (3:2)" },
  { value: "16:9", label: "Widescreen (16:9)" },
  { value: "21:9", label: "Cinema (21:9)" },
  { value: CUSTOM, label: "Custom W:H" },
];

interface AspectRatioSectionProps {
  aspectRatio: string;
  onAspectRatioChange: (aspectRatio: string) => void;
  /** The text in the custom W:H field, or null when a preset is picked. */
  customRatio: string | null;
  onCustomRatioChange: (customRatio: string | null) => void;
}

export function AspectRatioSection({
  aspectRatio,
  onAspectRatioChange,
  customRatio,
  onCustomRatioChange,
}: AspectRatioSectionProps) {
  // An invalid value keeps the last valid Aspect Ratio.
  const isCustomRatioInvalid = customRatio !== null && parseRatio(customRatio) === null;

  return (
    <FieldSet>
      <FieldLegend>Aspect Ratio</FieldLegend>
      <Select
        items={ASPECT_RATIOS}
        value={customRatio === null ? aspectRatio : CUSTOM}
        onValueChange={(value) => {
          if (!value) return;
          if (value === CUSTOM) {
            onCustomRatioChange(aspectRatio === ORIGINAL ? "" : aspectRatio);
          } else {
            onCustomRatioChange(null);
            onAspectRatioChange(value);
          }
        }}
      >
        <SelectTrigger className="w-full" aria-label="Aspect Ratio">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {ASPECT_RATIOS.map((r) => (
            <SelectItem key={r.value} value={r.value}>
              {r.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {customRatio !== null && (
        <Field data-invalid={isCustomRatioInvalid || undefined}>
          <FieldLabel htmlFor="custom-ratio">Custom W:H</FieldLabel>
          <Input
            id="custom-ratio"
            value={customRatio}
            placeholder="5:7"
            aria-invalid={isCustomRatioInvalid}
            aria-describedby={isCustomRatioInvalid ? "custom-ratio-error" : undefined}
            onChange={(e) => {
              const text = e.target.value;
              onCustomRatioChange(text);
              if (parseRatio(text) !== null) onAspectRatioChange(text.trim());
            }}
          />
          {isCustomRatioInvalid && (
            <FieldError id="custom-ratio-error">
              Enter two numbers above zero, such as 5:7, from 1:10 to 10:1. The Preview keeps the last valid Aspect
              Ratio.
            </FieldError>
          )}
        </Field>
      )}
    </FieldSet>
  );
}
