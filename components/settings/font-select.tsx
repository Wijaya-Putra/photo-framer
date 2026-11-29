import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FONTS, FONT_ITEMS, type Font } from "@/app/fonts";

interface FontSelectProps {
  font: Font;
  onFontChange: (font: Font) => void;
}

/** The Font of all the text on the Framed Photo, in both Layouts. */
export function FontSelect({ font, onFontChange }: FontSelectProps) {
  return (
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
  );
}
