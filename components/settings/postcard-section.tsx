import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { SizeSelect } from "@/components/size-select";
import { FontSelect } from "@/components/settings/font-select";
import type { Font } from "@/app/fonts";
import type { PostcardEdits } from "@/lib/batch";
import type { FrameSettings } from "@/lib/frame-plan";
import type { PostcardText } from "@/lib/location";

interface PostcardSectionProps {
  settings: FrameSettings;
  onSettingsChange: (change: Partial<FrameSettings>) => void;
  font: Font;
  onFontChange: (font: Font) => void;
  /** The Selected Photo's Location and Shot Date as the Postcard shows them, or null when the Batch is empty. */
  postcardText: PostcardText | null;
  onPostcardEdit: (change: PostcardEdits) => void;
}

export function PostcardSection({
  settings,
  onSettingsChange,
  font,
  onFontChange,
  postcardText,
  onPostcardEdit,
}: PostcardSectionProps) {
  return (
    <FieldSet>
      <FieldLegend>Postcard</FieldLegend>
      <FieldGroup className="gap-4">
        <FontSelect font={font} onFontChange={onFontChange} />
        {postcardText && (
          <>
            <Field>
              <FieldLabel htmlFor="postcard-location">Location</FieldLabel>
              <Input
                id="postcard-location"
                value={postcardText.location}
                placeholder="City, Country"
                onChange={(e) => onPostcardEdit({ location: e.target.value })}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="postcard-shot-date">Shot Date</FieldLabel>
              <Input
                id="postcard-shot-date"
                value={postcardText.shotDate}
                placeholder="Wednesday, 20 July 2024"
                onChange={(e) => onPostcardEdit({ shotDate: e.target.value })}
              />
            </Field>
          </>
        )}
        <SizeSelect
          label="Location size"
          value={settings.locationFontSize}
          onChange={(locationFontSize) => onSettingsChange({ locationFontSize })}
        />
        <SizeSelect
          label="Shot Date size"
          value={settings.shotDateFontSize}
          onChange={(shotDateFontSize) => onSettingsChange({ shotDateFontSize })}
        />
      </FieldGroup>
    </FieldSet>
  );
}
