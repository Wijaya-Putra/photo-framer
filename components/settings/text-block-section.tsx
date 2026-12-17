"use client";

import { useRef } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FontSelect } from "@/components/settings/font-select";
import { SizeSelect } from "@/components/size-select";
import type { Font } from "@/app/fonts";
import { FIELD_NAMES, type TextBlock } from "@/lib/frame-plan";
import { insertAtCursor } from "@/lib/text-blocks";

/** The common Shot Date formats, so the user never types a format code. */
const DATE_FORMATS = [
  { label: "20 July 2024", insert: "{ShotDate}" },
  { label: "July 2024", insert: "{ShotDate:MMMM yyyy}" },
  { label: "2024年7月", insert: "{ShotDate:yyyy年M月}" },
  { label: "2024.07.20", insert: "{ShotDate:yyyy.MM.dd}" },
  { label: "Day only", insert: "{ShotDate:dd}" },
];

const SIDES = ["top", "right", "bottom", "left"].map((value) => ({ value, label: value[0].toUpperCase() + value.slice(1) }));
const ALIGNS = [
  { value: "start", label: "Start" },
  { value: "center", label: "Centre" },
  { value: "end", label: "End" },
];
const ROTATIONS = [0, 90, 180, 270].map((r) => ({ value: String(r), label: `${r}°` }));

interface OptionSelectProps {
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}

function OptionSelect({ label, items, value, onChange }: OptionSelectProps) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger className="w-full" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

interface TextBlockSectionProps {
  blocks: TextBlock[];
  onBlockChange: (id: string, change: Partial<TextBlock>) => void;
  onAdd: () => void;
  onDelete: (id: string) => void;
  /** The Text Edits of the Selected Photo, or null with no Photo. */
  edits: Record<string, string> | null;
  onEdit: (id: string, text: string) => void;
  onResetEdit: (id: string) => void;
}

/** The Text Blocks of the whole Batch: edit, restyle, add and delete. */
export function TextBlockSection({ blocks, onBlockChange, onAdd, onDelete, edits, onEdit, onResetEdit }: TextBlockSectionProps) {
  const inputs = useRef(new Map<string, HTMLInputElement>());

  // The input keeps its selection after a click on a button, so the insert goes where the cursor was.
  const insert = (b: TextBlock, what: string) => {
    const input = inputs.current.get(b.id);
    const start = input?.selectionStart ?? b.text.length;
    const end = input?.selectionEnd ?? start;
    const { text, cursor } = insertAtCursor(b.text, start, end, what);
    onBlockChange(b.id, { text });
    // After React draws the new text and a closing menu gives back its focus.
    setTimeout(() => {
      input?.focus();
      input?.setSelectionRange(cursor, cursor);
    }, 0);
  };

  return (
    <FieldSet>
      <FieldLegend>Text Blocks</FieldLegend>
      <FieldGroup className="gap-4">
        {blocks.map((b, i) => {
          const name = `Text Block ${i + 1}`;
          return (
            <FieldSet key={b.id} className="gap-3 rounded-lg border p-3">
              <div className="flex items-center justify-between gap-2">
                <FieldLegend variant="label" className="mb-0">
                  {name}
                </FieldLegend>
                <Button variant="ghost" size="icon-sm" onClick={() => onDelete(b.id)} aria-label={`Delete ${name}`}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <Field>
                <FieldLabel htmlFor={`text-${b.id}`}>Text (**bold**)</FieldLabel>
                <Input
                  id={`text-${b.id}`}
                  ref={(el) => {
                    if (el) inputs.current.set(b.id, el);
                    else inputs.current.delete(b.id);
                  }}
                  value={b.text}
                  onChange={(e) => onBlockChange(b.id, { text: e.target.value })}
                />
              </Field>
              {edits && (
                <Field>
                  <FieldLabel htmlFor={`edit-${b.id}`}>Text for this Photo (**bold**, Fields)</FieldLabel>
                  <div className="flex gap-2">
                    <Input id={`edit-${b.id}`} value={edits[b.id] ?? b.text} onChange={(e) => onEdit(b.id, e.target.value)} />
                    {b.id in edits && (
                      <Button variant="outline" onClick={() => onResetEdit(b.id)} aria-label={`Reset the text of ${name} for this Photo`}>
                        Reset
                      </Button>
                    )}
                  </div>
                </Field>
              )}
              <div className="flex flex-wrap gap-1.5">
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="outline" size="sm" aria-label={`Insert a Field in ${name}`} />}>
                    Field <ChevronDown aria-hidden />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    {FIELD_NAMES.map((field) => (
                      <DropdownMenuItem key={field} onClick={() => insert(b, `{${field}}`)}>
                        {field}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
                {DATE_FORMATS.map((f) => (
                  <Button
                    key={f.insert}
                    variant="outline"
                    size="sm"
                    aria-label={`Insert Shot Date as ${f.label} in ${name}`}
                    onClick={() => insert(b, f.insert)}
                  >
                    {f.label}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <OptionSelect label="Frame side" items={SIDES} value={b.side} onChange={(side) => onBlockChange(b.id, { side: side as TextBlock["side"] })} />
                <OptionSelect label="Alignment" items={ALIGNS} value={b.align} onChange={(align) => onBlockChange(b.id, { align: align as TextBlock["align"], along: undefined })} />
                <Field className="col-span-2">
                  <FieldLabel>Font</FieldLabel>
                  <FontSelect font={b.font as Font} onFontChange={(font) => onBlockChange(b.id, { font })} />
                </Field>
                <SizeSelect label="Size" value={b.size} onChange={(size) => onBlockChange(b.id, { size })} />
                <OptionSelect
                  label="Rotation"
                  items={ROTATIONS}
                  value={String(b.rotation)}
                  onChange={(r) => onBlockChange(b.id, { rotation: Number(r) as TextBlock["rotation"] })}
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant={b.weight === "bold" ? "secondary" : "outline"}
                  size="sm"
                  aria-pressed={b.weight === "bold"}
                  aria-label={`Bold all of ${name}`}
                  onClick={() => onBlockChange(b.id, { weight: b.weight === "bold" ? "regular" : "bold" })}
                >
                  Bold
                </Button>
                <Button
                  variant={b.color === "auto" ? "secondary" : "outline"}
                  size="sm"
                  aria-pressed={b.color === "auto"}
                  aria-label={`Automatic colour for ${name}`}
                  onClick={() => onBlockChange(b.id, { color: b.color === "auto" ? "#000000" : "auto" })}
                >
                  Auto colour
                </Button>
                {b.color !== "auto" && (
                  <Input
                    type="color"
                    aria-label={`Colour of ${name}`}
                    title="Pick any colour"
                    value={b.color}
                    onChange={(e) => onBlockChange(b.id, { color: e.target.value })}
                    className="w-12 shrink-0 cursor-pointer p-0.5"
                  />
                )}
              </div>
            </FieldSet>
          );
        })}
        <Button variant="outline" onClick={onAdd}>
          <Plus aria-hidden /> Add a Text Block
        </Button>
      </FieldGroup>
    </FieldSet>
  );
}
