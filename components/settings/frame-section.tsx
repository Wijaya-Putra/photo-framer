import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SizeSlider } from "@/components/size-slider";
import type { FrameSettings } from "@/lib/frame-plan";

const FRAME_PRESETS = [
  { value: "#ffffff", label: "White" },
  { value: "#000000", label: "Black" },
];

interface FrameSectionProps {
  settings: FrameSettings;
  onSettingsChange: (change: Partial<FrameSettings>) => void;
}

export function FrameSection({ settings, onSettingsChange }: FrameSectionProps) {
  return (
    <FieldSet>
      <FieldLegend>Frame</FieldLegend>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel id="frame-colour-label" htmlFor="frame-colour">
            Frame colour
          </FieldLabel>
          <div role="group" aria-labelledby="frame-colour-label" className="flex gap-2">
            {FRAME_PRESETS.map((preset) => (
              <Button
                key={preset.value}
                variant={settings.frameColor === preset.value ? "secondary" : "outline"}
                aria-pressed={settings.frameColor === preset.value}
                className="flex-1"
                onClick={() => onSettingsChange({ frameColor: preset.value })}
              >
                <span aria-hidden className="size-3 rounded-full border" style={{ background: preset.value }} />
                {preset.label}
              </Button>
            ))}
            <Input
              id="frame-colour"
              type="color"
              title="Pick any colour"
              value={settings.frameColor}
              onChange={(e) => onSettingsChange({ frameColor: e.target.value })}
              className="w-12 shrink-0 cursor-pointer p-0.5"
            />
          </div>
        </Field>
        <SizeSlider
          label="Frame width"
          value={settings.frameWidth}
          max={0.1}
          onChange={(frameWidth) => onSettingsChange({ frameWidth })}
        />
        {/* Postcard has no Caption, so it has no Caption spaces. */}
        {settings.layout === "classic" && (
          <>
            <SizeSlider
              label="Space below photo"
              value={settings.textGap}
              max={0.15}
              onChange={(textGap) => onSettingsChange({ textGap })}
            />
            <SizeSlider
              label="Space below caption"
              value={settings.bottomPadding}
              max={0.1}
              onChange={(bottomPadding) => onSettingsChange({ bottomPadding })}
            />
          </>
        )}
      </FieldGroup>
    </FieldSet>
  );
}
