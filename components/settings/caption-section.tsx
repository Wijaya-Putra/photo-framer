import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SizeSlider } from "@/components/size-slider";
import { FONTS, FONT_ITEMS, type Font } from "@/app/fonts";
import {
  CAPTION_TAGS,
  captionText,
  type CaptionEdits,
  type CaptionTag,
  type Exif,
  type FrameSettings,
} from "@/lib/frame-plan";

const TAG_LABELS: Record<CaptionTag, string> = {
  Make: "Make",
  Model: "Model",
  FocalLength: "Focal length",
  FNumber: "Aperture",
  ExposureTime: "Shutter speed",
  ISOSpeedRatings: "ISO",
};

interface CaptionSectionProps {
  settings: FrameSettings;
  onSettingsChange: (change: Partial<FrameSettings>) => void;
  font: Font;
  onFontChange: (font: Font) => void;
  /** The Selected Photo, or null when the Batch is empty. */
  selectedPhoto: { exif: Exif; captionEdits: CaptionEdits } | null;
  onCaptionEdit: (change: CaptionEdits) => void;
}

export function CaptionSection({
  settings,
  onSettingsChange,
  font,
  onFontChange,
  selectedPhoto,
  onCaptionEdit,
}: CaptionSectionProps) {
  const exif = selectedPhoto?.exif ?? {};
  const captionEdits = selectedPhoto?.captionEdits ?? {};
  const allValidTags = CAPTION_TAGS.filter((tag) => exif[tag]);
  const isAllTagsVisible = allValidTags.length > 0 && allValidTags.every((tag) => settings.visibleTags.includes(tag));
  // The fields show the edited text as typed, else the EXIF text the tags give.
  const exifCaption = captionText(exif, settings.visibleTags);

  const toggleAllTagsVisibility = () => {
    // All tags, not only the Selected Photo's: the setting is shared by every Photo in the Batch.
    onSettingsChange({ visibleTags: isAllTagsVisible ? [] : CAPTION_TAGS });
  };

  const toggleTagVisibility = (tag: CaptionTag) => {
    const visible = settings.visibleTags;
    onSettingsChange({ visibleTags: visible.includes(tag) ? visible.filter((t) => t !== tag) : [...visible, tag] });
  };

  return (
    <FieldSet>
      <FieldLegend>Caption</FieldLegend>
      <FieldGroup className="gap-4">
        <Select
          items={FONT_ITEMS}
          value={font}
          onValueChange={(value) => {
            if (value) onFontChange(value as Font);
          }}
        >
          <SelectTrigger className="w-full" aria-label="Font">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {FONT_ITEMS.map((item) => (
              <SelectItem key={item.value} value={item.value} className={FONTS[item.value].font.className}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {allValidTags.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            <Field orientation="horizontal" className="col-span-2">
              <Checkbox id="tag-all" checked={isAllTagsVisible} onCheckedChange={toggleAllTagsVisibility} />
              <FieldLabel htmlFor="tag-all">All</FieldLabel>
            </Field>
            {allValidTags.map((tag) => (
              <Field orientation="horizontal" key={tag}>
                <Checkbox
                  id={`tag-${tag}`}
                  checked={settings.visibleTags.includes(tag)}
                  onCheckedChange={() => toggleTagVisibility(tag)}
                />
                <FieldLabel htmlFor={`tag-${tag}`}>{TAG_LABELS[tag]}</FieldLabel>
              </Field>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {selectedPhoto ? "This photo has no camera data." : "Choose a photo to see its camera data."}
          </p>
        )}
        {selectedPhoto && (
          <>
            <Field>
              <FieldLabel htmlFor="caption-camera">Camera Line</FieldLabel>
              <InputGroup>
                {/* "Shot on" is fixed text outside the field, so the user cannot edit or remove it. */}
                <InputGroupAddon>
                  <InputGroupText>Shot on</InputGroupText>
                </InputGroupAddon>
                <InputGroupInput
                  id="caption-camera"
                  value={captionEdits.camera ?? exifCaption.camera}
                  placeholder="Camera name"
                  onChange={(e) => onCaptionEdit({ camera: e.target.value })}
                />
                {captionEdits.camera !== undefined && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton onClick={() => onCaptionEdit({ camera: undefined })}>Reset to EXIF</InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </Field>
            <Field>
              <FieldLabel htmlFor="caption-exposure">Exposure Line</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="caption-exposure"
                  value={captionEdits.exposure ?? exifCaption.exposure}
                  placeholder="Focal length, aperture, shutter speed, ISO"
                  onChange={(e) => onCaptionEdit({ exposure: e.target.value })}
                />
                {captionEdits.exposure !== undefined && (
                  <InputGroupAddon align="inline-end">
                    <InputGroupButton onClick={() => onCaptionEdit({ exposure: undefined })}>
                      Reset to EXIF
                    </InputGroupButton>
                  </InputGroupAddon>
                )}
              </InputGroup>
            </Field>
          </>
        )}
        <SizeSlider
          label="Camera Line size"
          value={settings.cameraFontSize}
          max={0.06}
          onChange={(cameraFontSize) => onSettingsChange({ cameraFontSize })}
        />
        <SizeSlider
          label="Exposure Line size"
          value={settings.exposureFontSize}
          max={0.05}
          onChange={(exposureFontSize) => onSettingsChange({ exposureFontSize })}
        />
        <SizeSlider
          label="Space between lines"
          value={settings.lineGap}
          max={0.1}
          onChange={(lineGap) => onSettingsChange({ lineGap })}
        />
      </FieldGroup>
    </FieldSet>
  );
}
