import { Button } from "@/components/ui/button";
import { LAYOUTS, type Layout } from "@/lib/frame-plan";

const LABELS: Record<Layout, string> = { classic: "Classic", postcard: "Postcard", instant: "Instant", gallery: "Gallery", spine: "Spine" };

interface LayoutSwitchProps {
  layout: Layout;
  onLayoutChange: (layout: Layout) => void;
}

/** The Layout of the whole Batch. */
export function LayoutSwitch({ layout, onLayoutChange }: LayoutSwitchProps) {
  return (
    <div role="group" aria-label="Layout" className="grid grid-cols-2 gap-2">
      {LAYOUTS.map((value) => (
        <Button
          key={value}
          variant={layout === value ? "secondary" : "outline"}
          aria-pressed={layout === value}
          className="flex-1"
          onClick={() => onLayoutChange(value)}
        >
          {LABELS[value]}
        </Button>
      ))}
    </div>
  );
}
