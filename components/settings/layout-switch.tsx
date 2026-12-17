import { Button } from "@/components/ui/button";
import type { Layout } from "@/lib/frame-plan";

const LAYOUTS: { value: Layout; label: string }[] = [
  { value: "classic", label: "Classic" },
  { value: "postcard", label: "Postcard" },
  { value: "instant", label: "Instant" },
  { value: "gallery", label: "Gallery" },
  { value: "spine", label: "Spine" },
];

interface LayoutSwitchProps {
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
}

/** The Layout of the whole Batch. */
export function LayoutSwitch({ layout, onLayoutChange }: LayoutSwitchProps) {
  return (
    <div role="group" aria-label="Layout" className="grid grid-cols-2 gap-2">
      {LAYOUTS.map((l) => (
        <Button
          key={l.value}
          variant={layout === l.value ? "secondary" : "outline"}
          aria-pressed={layout === l.value}
          className="flex-1"
          onClick={() => onLayoutChange(l.value)}
        >
          {l.label}
        </Button>
      ))}
    </div>
  );
}
