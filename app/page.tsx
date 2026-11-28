"use client";

import { useEffect, useRef, useState } from "react";
import ExifReader from "exifreader";
import { zipSync } from "fflate";
import { Download, FileArchive, RotateCcw, RotateCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Spinner } from "@/components/ui/spinner";
import { Separator } from "@/components/ui/separator";
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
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
  captionText,
  FULL,
  ORIGINAL,
  parseRatio,
  type CaptionEdits,
  type CaptionTag,
  type Exif,
  type FrameSettings,
  type Rotation,
} from "@/lib/frame-plan";
import { createRenderer, type RenderJob, type Renderer } from "@/lib/renderer";
import { fontFaceRulesInDocument, fontFacesFor } from "@/lib/caption-font";
import { CAPTION_FONTS, CAPTION_FONT_ITEMS, type CaptionFont } from "@/app/fonts";
import { framedFileNames, zipName } from "@/lib/download-name";
import { cn } from "@/lib/utils";
import { MAX_BATCH_SIZE, editCaption, fitToBatch, isHeic, rotatePhoto, selectionAfterRemove } from "@/lib/batch";

const DOWNLOAD_WIDTHS = [
  { value: "1080", label: "1080 px wide" },
  { value: "2048", label: "2048 px wide" },
  { value: "4096", label: "4096 px wide" },
  { value: FULL, label: "Full (the cropped Photo's own pixels)" },
];
const THUMBNAIL_WIDTH = 200;

/** A Photo in the Batch. Only the file reference and a small thumbnail stay in memory. */
interface BatchPhoto {
  id: string;
  file: File;
  exif: Exif;
  thumbnailUrl: string;
  rotation: Rotation;
  captionEdits: CaptionEdits;
}
const MAX_PREVIEW_WIDTH = 2160;
const REDUCED_NOTICE = "A bigger Framed Photo is past the canvas limit of this browser.";

/** The per-Photo part of a render job. */
const photoJob = ({ file, exif, rotation, captionEdits }: BatchPhoto) => ({ file, exif, rotation, captionEdits });

function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.download = name;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const TAG_LABELS: Record<CaptionTag, string> = {
  Make: "Make",
  Model: "Model",
  FocalLength: "Focal length",
  FNumber: "Aperture",
  ExposureTime: "Shutter speed",
  ISOSpeedRatings: "ISO",
};

const FRAME_PRESETS = [
  { value: "#ffffff", label: "White" },
  { value: "#000000", label: "Black" },
];

const CUSTOM = "custom";
const ASPECT_RATIOS = [
  { value: ORIGINAL, label: "Original (no crop)" },
  { value: "1:1", label: "Square (1:1)" },
  { value: "4:5", label: "Portrait (4:5)" },
  { value: "3:4", label: "Portrait (3:4)" },
  { value: "2:3", label: "Portrait (2:3)" },
  { value: "9:16", label: "Story (9:16)" },
  { value: "4:3", label: "Landscape (4:3)" },
  { value: "3:2", label: "Landscape (3:2)" },
  { value: "16:9", label: "Widescreen (16:9)" },
  { value: "21:9", label: "Cinema (21:9)" },
  { value: CUSTOM, label: "Custom W:H" },
];

/** The @font-face rules of a Caption font, for the render worker. Browser only. */
const captionFontFaces = (font: CaptionFont) =>
  fontFacesFor(CAPTION_FONTS[font].font.style.fontFamily, fontFaceRulesInDocument());

async function readExif(photo: File): Promise<Exif> {
  try {
    // EXIF sits in the first 64 KB of a JPEG; reading only the head keeps big Photos off the main thread.
    // shortcut: other formats can store EXIF later in the file; read the whole file when such formats show no Caption.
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

// Decodes the Photo once at thumbnail size; a Photo the browser cannot decode throws here.
// createImageBitmap decodes off the main thread, so only the small canvas draw runs on it.
async function makeThumbnail(photo: File): Promise<string> {
  const bitmap = await createImageBitmap(photo, {
    imageOrientation: "from-image",
    resizeWidth: THUMBNAIL_WIDTH,
    resizeQuality: "medium",
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  return URL.createObjectURL(await canvas.convertToBlob({ type: "image/jpeg", quality: 0.8 }));
}

// Preview render width: the column's width in device pixels, rounded up to a step so small resizes do not re-render.
const PREVIEW_WIDTH_STEP = 120;
function previewWidthFor(element: HTMLElement): number {
  const devicePixels = element.clientWidth * window.devicePixelRatio;
  return Math.min(MAX_PREVIEW_WIDTH, Math.max(PREVIEW_WIDTH_STEP, Math.ceil(devicePixels / PREVIEW_WIDTH_STEP) * PREVIEW_WIDTH_STEP));
}

export default function Home() {
  const [batch, setBatch] = useState<BatchPhoto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  // Counts Photos still on their way into the Batch too, so the limit holds while thumbnails load.
  const batchSize = useRef(0);
  const nextId = useRef(0);
  const selected = batch.find((p) => p.id === selectedId) ?? null;
  const photo = selected?.file ?? null;
  const exif = selected?.exif ?? {};
  const [settings, setSettings] = useState<FrameSettings>(DEFAULT_SETTINGS);
  const updateSettings = (change: Partial<FrameSettings>) => setSettings((s) => ({ ...s, ...change }));
  // The text in the custom W:H field, or null when a preset is picked. An invalid value keeps the last valid Aspect Ratio.
  const [customRatio, setCustomRatio] = useState<string | null>(null);
  const isCustomRatioInvalid = customRatio !== null && parseRatio(customRatio) === null;

  // Preview
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A value from DOWNLOAD_WIDTHS, as the Select gives it.
  const [downloadWidth, setDownloadWidth] = useState("1080");
  const [captionFont, setCaptionFont] = useState<CaptionFont>("sans");
  // Set when the canvas limit made the last download smaller than the chosen size.
  const [sizeNotice, setSizeNotice] = useState<string | null>(null);
  // The Photo the Batch ZIP renders now, or null when no ZIP is on its way.
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const cancelZip = useRef(false);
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
    // All tags, not only the Selected Photo's: the setting is shared by every Photo in the Batch.
    updateSettings({ visibleTags: isAllTagsVisible ? [] : CAPTION_TAGS });
  };

  const toggleTagVisibility = (tag: CaptionTag) => {
    const visible = settings.visibleTags;
    updateSettings({ visibleTags: visible.includes(tag) ? visible.filter((t) => t !== tag) : [...visible, tag] });
  };

  // One Photo at a time, so only one full-size decode is in memory and the page stays responsive.
  const addPhotos = async (picked: File[]) => {
    const { accepted, rejectedCount } = fitToBatch(picked, batchSize.current);
    batchSize.current += accepted.length;
    // Append, not replace: an earlier add can still be loading and add its own messages.
    const notify = (message: string) => setNotices((n) => [...n, message]);
    setNotices([]);
    if (rejectedCount > 0) {
      notify(`A Batch holds up to ${MAX_BATCH_SIZE} photos, so ${rejectedCount} photo(s) were not added.`);
    }

    for (const file of accepted) {
      try {
        const thumbnailUrl = await makeThumbnail(file);
        const added: BatchPhoto = {
          id: String(nextId.current++),
          file,
          exif: await readExif(file),
          thumbnailUrl,
          rotation: 0,
          captionEdits: {},
        };
        setBatch((b) => [...b, added]);
        setSelectedId((id) => id ?? added.id);
      } catch (err) {
        console.error(`Could not decode ${file.name}:`, err);
        batchSize.current--;
        notify(
          isHeic(file)
            ? `This browser cannot open the HEIC photo ${file.name}. Export it as JPEG and add it again.`
            : `This browser cannot open ${file.name}, so it was skipped.`,
        );
      }
    }
  };

  const removePhoto = (removed: BatchPhoto) => {
    URL.revokeObjectURL(removed.thumbnailUrl);
    batchSize.current--;
    setSelectedId((id) => selectionAfterRemove(batch.map((p) => p.id), removed.id, id));
    setBatch((b) => b.filter((p) => p !== removed));
    if (batch.length === 1) {
      // The Batch is empty now: drop the old Preview so the next Batch does not show it.
      latestRequest.current++;
      setIsUpdatingPreview(false);
      setError(null);
      setPreviewUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return null;
      });
    }
  };

  const rotateSelected = (by: -90 | 90) => {
    if (selectedId) setBatch((b) => rotatePhoto(b, selectedId, by));
  };

  const editSelectedCaption = (change: CaptionEdits) => {
    if (selectedId) setBatch((b) => editCaption(b, selectedId, change));
  };
  // The fields show the edited text as typed, else the EXIF text the tags give.
  const captionEdits = selected?.captionEdits ?? {};
  const exifCaption = captionText(exif, settings.visibleTags);

  // Preview: render in the worker; only the newest request may update the Preview.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!selected || !renderer) return;
    const { file } = selected;
    const request = ++latestRequest.current;
    setIsUpdatingPreview(true);

    renderer
      .render({ ...photoJob(selected), settings, outputWidth: previewWidth, fontFaces: captionFontFaces(captionFont) })
      .then(({ blob }) => {
        if (request !== latestRequest.current) return;
        setError(null);
        // The Photo or the settings changed, so the last download notice is out of date.
        setSizeNotice(null);
        setPreviewUrl((old) => {
          if (old) URL.revokeObjectURL(old);
          return URL.createObjectURL(blob);
        });
      })
      .catch((err: Error) => {
        if (request !== latestRequest.current) return;
        console.error("Error rendering Preview:", err);
        setError(`This browser cannot open ${file.name}.`);
      })
      .finally(() => {
        if (request === latestRequest.current) setIsUpdatingPreview(false);
      });
  }, [selected, settings, previewWidth, captionFont]);

  // Download: render again at full download width.
  const downloadJob = (p: BatchPhoto): RenderJob => ({
    ...photoJob(p),
    settings,
    outputWidth: downloadWidth === FULL ? FULL : Number(downloadWidth),
    fontFaces: captionFontFaces(captionFont),
  });

  const handleDownload = async () => {
    const renderer = rendererRef.current;
    if (!selected || !renderer) return;
    const { file } = selected;
    try {
      setSizeNotice(null);
      const { blob, width, reduced } = await renderer.render(downloadJob(selected));
      if (reduced) setSizeNotice(`The download is ${width} px wide, smaller than you chose. ${REDUCED_NOTICE}`);
      // The same name as inside the Batch ZIP.
      saveFile(blob, framedFileNames(batch.map((p) => p.file.name))[batch.indexOf(selected)]);
    } catch (err) {
      console.error("Error rendering download:", err);
      setError(`Could not make the download for ${file.name}.`);
    }
  };

  // Batch ZIP: one Photo at a time, so only one full-size decode and canvas are in memory.
  const handleZipDownload = async () => {
    const renderer = rendererRef.current;
    if (!renderer || batch.length === 0) return;
    // The Batch and settings as they are now: changes during the render do not mix into this ZIP.
    const photos = batch;
    const jobs = photos.map(downloadJob);
    const names = framedFileNames(photos.map((p) => p.file.name));
    const files: Record<string, Uint8Array> = {};
    let reducedCount = 0;
    cancelZip.current = false;
    setSizeNotice(null);
    let rendering = ""; // the name of the Photo in the worker, for the error message
    try {
      for (const [i, job] of jobs.entries()) {
        rendering = photos[i].file.name;
        setZipProgress({ current: i + 1, total: photos.length });
        const { blob, reduced } = await renderer.render(job);
        // The worker finishes the Photo it has, but nothing more renders and no download starts.
        if (cancelZip.current) return;
        files[names[i]] = new Uint8Array(await blob.arrayBuffer());
        if (reduced) reducedCount++;
      }
      rendering = "";
      // shortcut: the ZIP is built in memory, with a peak of about twice the sum of the JPEGs; stream it with fflate's Zip class if Batches grow past a few hundred MB.
      // JPEGs do not compress further, so the ZIP only stores them (level 0).
      saveFile(new Blob([zipSync(files, { level: 0 })], { type: "application/zip" }), zipName(new Date()));
      if (reducedCount > 0) setSizeNotice(`${reducedCount} photo(s) in the ZIP are smaller than you chose. ${REDUCED_NOTICE}`);
    } catch (err) {
      console.error("Error rendering ZIP download:", err);
      setError(rendering ? `Could not render ${rendering}, so the ZIP download did not start.` : "Could not make the ZIP download.");
    } finally {
      setZipProgress(null);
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
          {[error, ...notices].filter(Boolean).map((message, i) => (
            <Alert variant="destructive" key={i}>
              <AlertDescription role="alert">{message}</AlertDescription>
            </Alert>
          ))}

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

              {/* Rotation of the Selected Photo only */}
              <div className="flex justify-center gap-2">
                <Button variant="outline" size="icon" onClick={() => rotateSelected(-90)} aria-label="Rotate left">
                  <RotateCcw aria-hidden />
                </Button>
                <Button variant="outline" size="icon" onClick={() => rotateSelected(90)} aria-label="Rotate right">
                  <RotateCw aria-hidden />
                </Button>
              </div>

              {/* Thumbnail row: every Photo in the Batch; a click selects it */}
              <section aria-label="Photos" className="flex gap-3 overflow-x-auto pt-2 pb-1">
                {batch.map((p) => (
                  <div key={p.id} className="relative shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(p.id)}
                      aria-pressed={p.id === selectedId}
                      className={cn(
                        "block size-20 overflow-hidden rounded-lg border-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                        p.id === selectedId ? "border-ring" : "border-transparent opacity-70 hover:opacity-100",
                      )}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL */}
                      <img
                        src={p.thumbnailUrl}
                        alt={p.file.name}
                        style={{ rotate: `${p.rotation}deg` }}
                        className="size-full object-cover"
                      />
                    </button>
                    <Button
                      variant="secondary"
                      size="icon-xs"
                      onClick={() => removePhoto(p)}
                      aria-label={`Remove ${p.file.name}`}
                      className="absolute -top-2 -right-2 rounded-full shadow"
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                ))}
                <PhotoDropZone onPhotos={addPhotos} compact />
              </section>
            </>
          ) : (
            <PhotoDropZone onPhotos={addPhotos} />
          )}
        </main>

        {/* Settings panel: right on a desktop, after the Preview on a phone */}
        <aside className="flex flex-col gap-6 rounded-xl border bg-card p-4 text-card-foreground lg:sticky lg:top-6 lg:self-start">
          <FieldSet>
            <FieldLegend>Caption</FieldLegend>
            <FieldGroup className="gap-4">
              <Select
                items={CAPTION_FONT_ITEMS}
                value={captionFont}
                onValueChange={(font) => {
                  if (font) setCaptionFont(font as CaptionFont);
                }}
              >
                <SelectTrigger className="w-full" aria-label="Caption font">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CAPTION_FONT_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value} className={CAPTION_FONTS[item.value].font.className}>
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
                  {photo ? "This photo has no camera data." : "Choose a photo to see its camera data."}
                </p>
              )}
              {photo && (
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
                        onChange={(e) => editSelectedCaption({ camera: e.target.value })}
                      />
                      {captionEdits.camera !== undefined && (
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton onClick={() => editSelectedCaption({ camera: undefined })}>
                            Reset to EXIF
                          </InputGroupButton>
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
                        onChange={(e) => editSelectedCaption({ exposure: e.target.value })}
                      />
                      {captionEdits.exposure !== undefined && (
                        <InputGroupAddon align="inline-end">
                          <InputGroupButton onClick={() => editSelectedCaption({ exposure: undefined })}>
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
              <Field>
                <FieldLabel id="frame-colour-label" htmlFor="frame-colour">
                  Frame colour
                </FieldLabel>
                <div role="group" aria-labelledby="frame-colour-label" className="flex gap-2">
                  {FRAME_PRESETS.map((preset) => (
                    <Button
                      key={preset.value}
                      variant={settings.frameColor === preset.value ? "secondary" : "outline"}
                      aria-pressed={settings.frameColor === preset.value}
                      className="flex-1"
                      onClick={() => updateSettings({ frameColor: preset.value })}
                    >
                      <span aria-hidden className="size-3 rounded-full border" style={{ background: preset.value }} />
                      {preset.label}
                    </Button>
                  ))}
                  <Input
                    id="frame-colour"
                    type="color"
                    title="Pick any colour"
                    value={settings.frameColor}
                    onChange={(e) => updateSettings({ frameColor: e.target.value })}
                    className="w-12 shrink-0 cursor-pointer p-0.5"
                  />
                </div>
              </Field>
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
              value={customRatio === null ? settings.aspectRatio : CUSTOM}
              onValueChange={(aspectRatio) => {
                if (!aspectRatio) return;
                if (aspectRatio === CUSTOM) {
                  setCustomRatio(settings.aspectRatio === ORIGINAL ? "" : settings.aspectRatio);
                } else {
                  setCustomRatio(null);
                  updateSettings({ aspectRatio });
                }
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
            {customRatio !== null && (
              <Field data-invalid={isCustomRatioInvalid || undefined}>
                <FieldLabel htmlFor="custom-ratio">Custom W:H</FieldLabel>
                <Input
                  id="custom-ratio"
                  value={customRatio}
                  placeholder="5:7"
                  aria-invalid={isCustomRatioInvalid}
                  aria-describedby={isCustomRatioInvalid ? "custom-ratio-error" : undefined}
                  onChange={(e) => {
                    const text = e.target.value;
                    setCustomRatio(text);
                    if (parseRatio(text) !== null) updateSettings({ aspectRatio: text.trim() });
                  }}
                />
                {isCustomRatioInvalid && (
                  <FieldError id="custom-ratio-error">
                    Enter two numbers above zero, such as 5:7, from 1:10 to 10:1. The Preview keeps the last
                    valid Aspect Ratio.
                  </FieldError>
                )}
              </Field>
            )}
          </FieldSet>

          <Separator />

          <FieldSet>
            <FieldLegend>Output</FieldLegend>
            <Select
              items={DOWNLOAD_WIDTHS}
              value={downloadWidth}
              onValueChange={(size) => {
                if (size) {
                  setDownloadWidth(size);
                  setSizeNotice(null);
                }
              }}
            >
              <SelectTrigger className="w-full" aria-label="Download Width">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOWNLOAD_WIDTHS.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-sm text-muted-foreground">JPEG, no EXIF data.</p>
            {sizeNotice && (
              <Alert>
                <AlertDescription role="status">{sizeNotice}</AlertDescription>
              </Alert>
            )}
            <Button onClick={handleDownload} className="w-full" disabled={!previewUrl || zipProgress !== null}>
              <Download aria-hidden /> {batch.length > 1 ? "Download this photo" : "Download"}
            </Button>
            {batch.length > 1 &&
              (zipProgress ? (
                <div className="flex items-center gap-2">
                  <Spinner className="size-4 text-muted-foreground" aria-hidden />
                  <p role="status" className="flex-1 text-sm">
                    Rendering {zipProgress.current} of {zipProgress.total}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => (cancelZip.current = true)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button variant="outline" onClick={handleZipDownload} className="w-full" disabled={!previewUrl}>
                  <FileArchive aria-hidden /> Download all {batch.length} as ZIP
                </Button>
              ))}
          </FieldSet>
        </aside>
      </div>
    </div>
  );
}
