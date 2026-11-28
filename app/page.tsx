"use client";

import { useEffect, useRef, useState } from "react";
import ExifReader from "exifreader";
import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { Separator } from "@/components/ui/separator";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PhotoDropZone } from "@/components/photo-drop-zone";
import { SizeSlider } from "@/components/size-slider";
import { ThemeSwitch } from "@/components/theme-switch";

import {
  CAPTION_TAGS,
  DEFAULT_SETTINGS,
  type CaptionTag,
  type Exif,
  type FrameSettings,
} from "@/lib/frame-plan";
import { createRenderer, type Renderer } from "@/lib/renderer";
import { framedFileName } from "@/lib/download-name";

const DOWNLOAD_WIDTH = 1080;
const MAX_PREVIEW_WIDTH = 2160;

const TAG_LABELS: Record<CaptionTag, string> = {
  Make: "Make",
  Model: "Model",
  FocalLength: "Focal length",
  FNumber: "Aperture",
  ExposureTime: "Shutter speed",
  ISOSpeedRatings: "ISO",
};

const ASPECT_RATIOS = [
  { value: "1:1", label: "Square (1:1)" },
  { value: "4:5", label: "Portrait (4:5)" },
  { value: "9:16", label: "Story (9:16)" },
  { value: "3:2", label: "Landscape (3:2)" },
  { value: "16:9", label: "Widescreen (16:9)" },
];

async function readExif(photo: File): Promise<Exif> {
  try {
    // EXIF sits in the first 64 KB of a JPEG; reading only the head keeps big Photos off the main thread.
    // shortcut: other formats can store EXIF later in the file; read the whole file if #8 adds them.
    const tags = ExifReader.load(await photo.slice(0, 128 * 1024).arrayBuffer());
    const exif: Exif = {};
    for (const tag of CAPTION_TAGS) {
      const description = tags[tag]?.description;
      if (description) exif[tag] = String(description);
    }
    return exif;
  } catch (error) {
    // A Photo with no EXIF data still gets a Frame.
    console.info("No EXIF data found:", error);
    return {};
  }
}

// Preview render width: the column's width in device pixels, rounded up to a step so small resizes do not re-render.
const PREVIEW_WIDTH_STEP = 120;
function previewWidthFor(element: HTMLElement): number {
  const devicePixels = element.clientWidth * window.devicePixelRatio;
  return Math.min(MAX_PREVIEW_WIDTH, Math.max(PREVIEW_WIDTH_STEP, Math.ceil(devicePixels / PREVIEW_WIDTH_STEP) * PREVIEW_WIDTH_STEP));
}

export default function Home() {
  const [photo, setPhoto] = useState<File | null>(null);
  const [exif, setExif] = useState<Exif>({});
  const [settings, setSettings] = useState<FrameSettings>(DEFAULT_SETTINGS);
  const updateSettings = (change: Partial<FrameSettings>) => setSettings((s) => ({ ...s, ...change }));

  // Preview
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewWidth, setPreviewWidth] = useState(1080);
  const previewColumn = useRef<HTMLElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const latestRequest = useRef(0);

  const allValidTags = CAPTION_TAGS.filter((tag) => exif[tag]);
  const isAllTagsVisible =
    allValidTags.length > 0 && allValidTags.every((tag) => settings.visibleTags.includes(tag));

  useEffect(() => {
    rendererRef.current = createRenderer();
    return () => rendererRef.current?.terminate();
  }, []);

  useEffect(() => {
    const column = previewColumn.current;
    if (!column) return;
    const observer = new ResizeObserver(() => setPreviewWidth(previewWidthFor(column)));
    observer.observe(column);
    return () => observer.disconnect();
  }, []);

  const toggleAllTagsVisibility = () => {
    updateSettings({ visibleTags: isAllTagsVisible ? [] : allValidTags });
  };

  const toggleTagVisibility = (tag: CaptionTag) => {
    const visible = settings.visibleTags;
    updateSettings({ visibleTags: visible.includes(tag) ? visible.filter((t) => t !== tag) : [...visible, tag] });
  };

  const choosePhoto = async (picked: File) => {
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return null;
    });
    setExif(await readExif(picked));
    setPhoto(picked);
  };

  // Preview: render in the worker; only the newest request may update the Preview.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!photo || !renderer) return;
    const request = ++latestRequest.current;
    setIsUpdatingPreview(true);

    renderer
      .render({ file: photo, exif, settings, outputWidth: previewWidth })
      .then((blob) => {
        if (request !== latestRequest.current) return;
        setError(null);
        setPreviewUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
      })
      .catch((err: Error) => {
        if (request !== latestRequest.current) return;
        console.error("Error rendering Preview:", err);
        setError(`This browser cannot open ${photo.name}.`);
      })
      .finally(() => {
        if (request === latestRequest.current) setIsUpdatingPreview(false);
      });
  }, [photo, exif, settings, previewWidth]);

  // Download: render again at full download width.
  const handleDownload = async () => {
    const renderer = rendererRef.current;
    if (!photo || !renderer) return;
    try {
      const blob = await renderer.render({ file: photo, exif, settings, outputWidth: DOWNLOAD_WIDTH });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.download = framedFileName(photo.name);
      link.href = url;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (err) {
      console.error("Error rendering download:", err);
      setError(`Could not make the download for ${photo.name}.`);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3 lg:px-6">
        <h1 className="text-lg font-semibold">Photo Framer</h1>
        <ThemeSwitch />
      </header>

      <div className="grid flex-1 content-start gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:p-6">
        {/* Preview and thumbnails: first on a phone, wide left column on a desktop */}
        <main ref={previewColumn} className="flex min-w-0 flex-col gap-4">
          {error && (
            <Alert variant="destructive">
              <AlertDescription role="alert">{error}</AlertDescription>
            </Alert>
          )}

          {photo ? (
            <>
              <figure className="relative flex items-center justify-center rounded-xl bg-muted p-4 lg:p-8">
                {previewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a local blob URL; next/image adds nothing here
                  <img
                    src={previewUrl}
                    alt="Preview of the Framed Photo"
                    className="h-auto max-h-[75vh] w-auto max-w-full object-contain shadow-lg"
                  />
                ) : (
                  <div className="aspect-square w-full max-w-md" />
                )}
                {isUpdatingPreview && (
                  <Spinner className="absolute top-3 right-3 size-5 text-muted-foreground" aria-label="Updating the Preview" />
                )}
              </figure>

              {/* Thumbnail row: one Photo for now; the Batch (#8) fills it */}
              <section aria-label="Photos" className="flex gap-3 overflow-x-auto pb-1">
                {previewUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- a local blob URL
                  <img
                    src={previewUrl}
                    alt={photo.name}
                    className="size-20 shrink-0 rounded-lg border-2 border-ring object-cover"
                  />
                )}
                <PhotoDropZone onPhoto={choosePhoto} compact />
              </section>
            </>
          ) : (
            <PhotoDropZone onPhoto={choosePhoto} />
          )}
        </main>

        {/* Settings panel: right on a desktop, after the Preview on a phone */}
        <aside className="flex flex-col gap-6 rounded-xl border bg-card p-4 text-card-foreground lg:sticky lg:top-6 lg:self-start">
          <FieldSet>
            <FieldLegend>Caption</FieldLegend>
            <FieldGroup className="gap-4">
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
                  {photo ? "This photo has no camera data." : "Choose a photo to see its camera data."}
                </p>
              )}
              <SizeSlider
                label="Camera Line size"
                value={settings.cameraFontSize}
                max={0.06}
                onChange={(cameraFontSize) => updateSettings({ cameraFontSize })}
              />
              <SizeSlider
                label="Exposure Line size"
                value={settings.exposureFontSize}
                max={0.05}
                onChange={(exposureFontSize) => updateSettings({ exposureFontSize })}
              />
              <SizeSlider
                label="Space between lines"
                value={settings.lineGap}
                max={0.1}
                onChange={(lineGap) => updateSettings({ lineGap })}
              />
            </FieldGroup>
          </FieldSet>

          <Separator />

          <FieldSet>
            <FieldLegend>Frame</FieldLegend>
            <FieldGroup className="gap-4">
              <SizeSlider
                label="Frame width"
                value={settings.frameWidth}
                max={0.1}
                onChange={(frameWidth) => updateSettings({ frameWidth })}
              />
              <SizeSlider
                label="Space below photo"
                value={settings.textGap}
                max={0.15}
                onChange={(textGap) => updateSettings({ textGap })}
              />
              <SizeSlider
                label="Space below caption"
                value={settings.bottomPadding}
                max={0.1}
                onChange={(bottomPadding) => updateSettings({ bottomPadding })}
              />
            </FieldGroup>
          </FieldSet>

          <Separator />

          <FieldSet>
            <FieldLegend>Aspect Ratio</FieldLegend>
            <Select
              items={ASPECT_RATIOS}
              value={settings.aspectRatio}
              onValueChange={(aspectRatio) => {
                if (aspectRatio) updateSettings({ aspectRatio });
              }}
            >
              <SelectTrigger className="w-full" aria-label="Aspect Ratio">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ASPECT_RATIOS.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FieldSet>

          <Separator />

          <FieldSet>
            <FieldLegend>Output</FieldLegend>
            <p className="text-sm text-muted-foreground">JPEG, {DOWNLOAD_WIDTH} px wide, no EXIF data.</p>
            <Button onClick={handleDownload} className="w-full" disabled={!previewUrl}>
              <Download aria-hidden /> Download
            </Button>
          </FieldSet>
        </aside>
      </div>
    </div>
  );
}
