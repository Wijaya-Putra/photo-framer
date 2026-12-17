import { FieldGroup, FieldLegend, FieldSet } from "@/components/ui/field";
import { SizeSelect } from "@/components/size-select";
import { FontSelect } from "@/components/settings/font-select";
import type { Font } from "@/app/fonts";
import type { FrameSettings, TextBlock } from "@/lib/frame-plan";

// shortcut: the Text Block list (#40) replaces this section; until then it only sets the Font and the sizes. The text comes from Fields.
interface PostcardSectionProps {
  settings: FrameSettings;
  onBlockChange: (id: string, change: Partial<TextBlock>) => void;
  font: Font;
  onFontChange: (font: Font) => void;
}

export function PostcardSection({ settings, onBlockChange, font, onFontChange }: PostcardSectionProps) {
  return (
    <FieldSet>
      <FieldLegend>Postcard</FieldLegend>
      <FieldGroup className="gap-4">
        <FontSelect font={font} onFontChange={onFontChange} />
        {settings.textBlocks.map((b) => (
          <SizeSelect
            key={b.id}
            label={b.id === "location" ? "Location size" : "Shot Date size"}
            value={b.size}
            onChange={(size) => onBlockChange(b.id, { size })}
          />
        ))}
      </FieldGroup>
    </FieldSet>
  );
}
