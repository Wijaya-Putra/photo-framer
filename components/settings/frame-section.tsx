import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SizeSlider } from "@/components/size-slider";
import { SIDES } from "@/components/settings/sides";
import { MAX_FRAME_SIDE, type FrameSettings } from "@/lib/frame-plan";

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
        {SIDES.map(({ value: side, label }) => (
          <SizeSlider
            key={side}
            label={`${label} of the Frame`}
            value={settings.frame[side]}
            max={MAX_FRAME_SIDE}
            onChange={(size) => onSettingsChange({ frame: { ...settings.frame, [side]: size } })}
          />
        ))}
      </FieldGroup>
    </FieldSet>
  );
}
