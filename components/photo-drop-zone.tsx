"use client";

import { useState, type DragEvent } from "react";
import { ImagePlus } from "lucide-react";
import { cn } from "@/lib/utils";

interface PhotoDropZoneProps {
  onPhoto: (photo: File) => void;
  /** Small button-sized version for the thumbnail row; the large version is the empty state. */
  compact?: boolean;
}

/** Drop a Photo here, or click to choose one. */
export function PhotoDropZone({ onPhoto, compact = false }: PhotoDropZoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (event: DragEvent) => {
    event.preventDefault();
    setIsDragging(false);
    const photo = event.dataTransfer.files[0];
    if (photo) onPhoto(photo);
  };

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={cn(
        "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border text-muted-foreground transition-colors",
        "hover:border-ring hover:bg-muted/50 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50",
        isDragging && "border-ring bg-muted",
        compact ? "size-20 shrink-0 text-xs" : "min-h-[60vh] w-full p-8 text-center",
      )}
    >
      <ImagePlus className={compact ? "size-5" : "size-10"} aria-hidden />
      <span className={compact ? "sr-only" : "text-base font-medium text-foreground"}>
        {compact ? "Choose another photo" : "Drop photos here or click to choose"}
      </span>
      {!compact && <span className="text-sm">JPEG or PNG. Your photos stay on this device.</span>}
      {compact && <span aria-hidden>Change</span>}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(event) => {
          const photo = event.target.files?.[0];
          if (photo) onPhoto(photo);
          // Allow choosing the same file again.
          event.target.value = "";
        }}
      />
    </label>
  );
}
