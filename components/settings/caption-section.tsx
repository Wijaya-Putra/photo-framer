import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { SizeSelect } from "@/components/size-select";
import { FontSelect } from "@/components/settings/font-select";
import type { Font } from "@/app/fonts";
import type { FrameSettings, TextBlock } from "@/lib/frame-plan";

// shortcut: the Text Block list (#40) replaces this section; until then it only sets the Font and the sizes. The text comes from Fields.
interface CaptionSectionProps {
  settings: FrameSettings;
  onBlockChange: (id: string, change: Partial<TextBlock>) => void;
  font: Font;
  onFontChange: (font: Font) => void;
}

export function CaptionSection({ settings, onBlockChange, font, onFontChange }: CaptionSectionProps) {
  const sizeOf = (id: string) => settings.textBlocks.find((b) => b.id === id)?.size;
  const camera = sizeOf("camera");
  const exposure = sizeOf("exposure");

  return (
    <FieldSet>
      <FieldLegend>Caption</FieldLegend>
      <FieldGroup className="gap-4">
        <FontSelect font={font} onFontChange={onFontChange} />
        {camera !== undefined && (
          <SizeSelect label="Camera Line size" value={camera} onChange={(size) => onBlockChange("camera", { size })} />
        )}
        {exposure !== undefined && (
          <SizeSelect label="Exposure Line size" value={exposure} onChange={(size) => onBlockChange("exposure", { size })} />
        )}
      </FieldGroup>
    </FieldSet>
  );
}
