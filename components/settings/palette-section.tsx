"use client";

import { Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FieldLegend, FieldSet } from "@/components/ui/field";

/** Add the Palette to the Layout or delete it. The user moves it in the Preview, like a Text Block. */
export function PaletteSection({ shown, onShownChange }: { shown: boolean; onShownChange: (shown: boolean) => void }) {
  return (
    <FieldSet>
      <FieldLegend>Palette</FieldLegend>
      {shown ? (
        <Button variant="outline" onClick={() => onShownChange(false)}>
          <Trash2 aria-hidden /> Delete the Palette
        </Button>
      ) : (
        <Button variant="outline" onClick={() => onShownChange(true)}>
          <Plus aria-hidden /> Add the Palette
        </Button>
      )}
    </FieldSet>
  );
}
