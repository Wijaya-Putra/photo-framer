"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { zipSync } from "fflate";
import { RotateCcw, RotateCw, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Spinner } from "@/components/ui/spinner";
import { Separator } from "@/components/ui/separator";
import { PhotoDropZone } from "@/components/photo-drop-zone";
import { FeedbackLink } from "@/components/feedback-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { PaletteSection } from "@/components/settings/palette-section";
import { TextBlockSection } from "@/components/settings/text-block-section";
import { FrameSection } from "@/components/settings/frame-section";
import { AspectRatioSection } from "@/components/settings/aspect-ratio-section";
import { OutputSection } from "@/components/settings/output-section";
import { LayoutSwitch } from "@/components/settings/layout-switch";
import { TextBlockOverlay } from "@/components/text-block-overlay";

import {
  DEFAULT_SETTINGS,
  addPalette,
  addTextBlock,
  arrangementChanged,
  FULL,
  PALETTE_ID,
  layoutPreset,
  usesLocation,
  type FramePlan,
  type FrameSettings,
  type Layout,
  type PaletteItem,
  type Rotation,
  type TextBlock,
} from "@/lib/frame-plan";
import { arrangementSaver, loadArrangement } from "@/lib/saved-arrangement";
import { resetSettings as settingsForLayout } from "@/lib/text-blocks";
import { createRenderer, type RenderJob, type Renderer } from "@/lib/renderer";
import { fontFaceRulesInDocument, fontFacesFor } from "@/lib/font-faces";
import { makeThumbnail, readExif, saveFile } from "@/lib/photo-files";
import { FONTS, type Font } from "@/app/fonts";
import { framedFileNames, zipName } from "@/lib/download-name";
import { loadCities, nearestLocation, type Cities } from "@/lib/location";
import type { PhotoData } from "@/lib/photo-data";
import { cn } from "@/lib/utils";
import {
  MAX_BATCH_SIZE,
  blocksWithEdits,
  dropTextEdits,
  fitToBatch,
  isHeic,
  resetTextEdit,
  rotatePhoto,
  selectionAfterRemove,
  setTextEdit,
} from "@/lib/batch";

/** A Photo in the Batch. Only the file reference and a small thumbnail stay in memory. */
interface BatchPhoto {
  id: string;
  file: File;
  data: PhotoData;
  thumbnailUrl: string;
  rotation: Rotation;
  /** Text Edits by Text Block id (see GLOSSARY.md). */
  textEdits: Record<string, string>;
}
const MAX_PREVIEW_WIDTH = 2160;
const DEFAULT_DOWNLOAD_WIDTH = "1080";
const REDUCED_NOTICE = "A bigger Framed Photo is past the canvas limit of this browser.";

const browserStorage = () => window.localStorage;

/** The per-Photo part of a render job. */
const photoJob = (p: BatchPhoto, cities: Cities | null, settings: FrameSettings) => ({
  settings: { ...settings, textBlocks: blocksWithEdits(settings.textBlocks, p.textEdits) },
  file: p.file,
  data: p.data,
  rotation: p.rotation,
  location: cities && p.data.gps ? nearestLocation(cities, p.data.gps) : "",
});

/** The @font-face rules of each Font the Text Blocks use, for the render worker. Browser only. */
function fontFacesOf(blocks: readonly TextBlock[]) {
  const rules = [...fontFaceRulesInDocument()];
  return Object.fromEntries(
    [...new Set(blocks.map((b) => b.font))].map((key) => [key, fontFacesFor(FONTS[key as Font].font.style.fontFamily, rules)]),
  );
}

// Preview render width: the column's width in device pixels, rounded up to a step so small resizes do not re-render.
const PREVIEW_WIDTH_STEP = 120;
function previewWidthFor(element: HTMLElement): number {
  const devicePixels = element.clientWidth * window.devicePixelRatio;
  return Math.min(MAX_PREVIEW_WIDTH, Math.max(PREVIEW_WIDTH_STEP, Math.ceil(devicePixels / PREVIEW_WIDTH_STEP) * PREVIEW_WIDTH_STEP));
}

export default function FramePage() {
  const [batch, setBatch] = useState<BatchPhoto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notices, setNotices] = useState<string[]>([]);
  // Counts Photos still on their way into the Batch too, so the limit holds while thumbnails load.
  const batchSize = useRef(0);
  const nextId = useRef(0);
  const selected = batch.find((p) => p.id === selectedId) ?? null;
  const photo = selected?.file ?? null;
  const [settings, setSettings] = useState<FrameSettings>(DEFAULT_SETTINGS);
  // Knows the last Arrangement, so the defaults and the settings after a reset are not saved until the user changes the Arrangement.
  const [saver] = useState(() => arrangementSaver(browserStorage, DEFAULT_SETTINGS));
  const updateSettings = (change: Partial<FrameSettings>) => setSettings((s) => ({ ...s, ...change }));
  const updateBlock = (id: string, change: Partial<TextBlock>) =>
    setSettings((s) => ({ ...s, textBlocks: s.textBlocks.map((b) => (b.id === id ? { ...b, ...change } : b)) }));
  const updatePalette = (change: Partial<PaletteItem>) =>
    setSettings((s) => ({ ...s, palette: s.palette && { ...s.palette, ...change } }));
  // Picking a Layout replaces the Frame sides, the Text Blocks and the Palette; the Aspect Ratio and the colour stay.
  const applyLayout = (layout: Layout) => setSettings((s) => ({ ...s, ...layoutPreset(layout) }));
  // After the user changed the arrangement, the app asks before it replaces it.
  const [pendingLayout, setPendingLayout] = useState<Layout | null>(null);
  const changeLayout = (layout: Layout) => {
    if (layout === settings.layout) return;
    if (arrangementChanged(settings)) setPendingLayout(layout);
    else applyLayout(layout);
  };
  // The city list for the Location (ADR 0002): it loads when a Text Block uses {Location}.
  const needsLocation = usesLocation([...settings.textBlocks.map((b) => b.text), ...batch.flatMap((p) => Object.values(p.textEdits))]);
  const [cities, setCities] = useState<Cities | null>(null);
  // The text in the custom W:H field, or null when a preset is picked.
  const [customRatio, setCustomRatio] = useState<string | null>(null);

  // Preview
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPlan, setPreviewPlan] = useState<FramePlan | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [downloadWidth, setDownloadWidth] = useState(DEFAULT_DOWNLOAD_WIDTH);
  const [sizeNotice, setSizeNotice] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const cancelZip = useRef(false);
  const [previewWidth, setPreviewWidth] = useState(1080);
  const previewColumn = useRef<HTMLElement>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const latestRequest = useRef(0);

  useEffect(() => {
    rendererRef.current = createRenderer();
    return () => rendererRef.current?.terminate();
  }, []);

  // After the first render, because the server cannot read the saved Arrangement and both must draw the same page.
  useEffect(() => {
    const saved = loadArrangement(browserStorage, Object.keys(FONTS));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- runs once, from the browser storage
    if (saved) setSettings((s) => ({ ...s, ...saved }));
  }, []);

  useEffect(() => {
    saver.save(settings);
  }, [saver, settings]);

  useEffect(() => {
    const column = previewColumn.current;
    if (!column) return;
    const observer = new ResizeObserver(() => setPreviewWidth(previewWidthFor(column)));
    observer.observe(column);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!needsLocation || cities) return;
    loadCities().then(setCities, (err) => {
      console.error("Error loading the city list:", err);
      setNotices((n) => [...n, "The city list did not load, so {Location} stays empty."]);
    });
  }, [needsLocation, cities]);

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
          data: await readExif(file),
          thumbnailUrl,
          rotation: 0,
          textEdits: {},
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

  // Reset: every shared setting back to its default, with the Text Blocks of the current Layout; the Batch and per-Photo edits stay. The saved Arrangement goes too, until the next change. One render, so one Preview update.
  const resetSettings = () => {
    const reset = settingsForLayout(settings);
    saver.reset(reset);
    setSettings(reset);
    setCustomRatio(null);
    setDownloadWidth(DEFAULT_DOWNLOAD_WIDTH);
    setSizeNotice(null);
  };

  const rotateSelected = (by: -90 | 90) => {
    if (selectedId) setBatch((b) => rotatePhoto(b, selectedId, by));
  };

  // Preview: render in the worker; only the newest request may update the Preview.
  useEffect(() => {
    const renderer = rendererRef.current;
    if (!selected || !renderer) return;
    const { file } = selected;
    const request = ++latestRequest.current;
    setIsUpdatingPreview(true);

    renderer
      .render({ ...photoJob(selected, cities, settings), outputWidth: previewWidth, fontFaces: fontFacesOf(settings.textBlocks) })
      .then(({ blob, plan }) => {
        if (request !== latestRequest.current) return;
        setPreviewPlan(plan);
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
  }, [selected, settings, previewWidth, cities]);

  // A download right after a Text Block gets {Location} waits for the city list, so the Location is not left out.
  // A failed load already shows a notice; the download then goes on with the typed Locations only.
  const citiesForDownload = async () => (needsLocation ? (cities ?? (await loadCities().catch(() => null))) : null);

  // Download: render again at full download width.
  const downloadJob = (p: BatchPhoto, list: Cities | null): RenderJob => ({
    ...photoJob(p, list, settings),
    outputWidth: downloadWidth === FULL ? FULL : Number(downloadWidth),
    fontFaces: fontFacesOf(settings.textBlocks),
  });

  const handleDownload = async () => {
    const renderer = rendererRef.current;
    if (!selected || !renderer) return;
    const { file } = selected;
    try {
      setSizeNotice(null);
      const { blob, width, reduced } = await renderer.render(downloadJob(selected, await citiesForDownload()));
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
    const list = await citiesForDownload();
    const jobs = photos.map((p) => downloadJob(p, list));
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

  // Desktop: the page does not scroll; only the settings panel does. A phone keeps the page scroll.
  return (
    <div className="flex min-h-screen flex-col lg:h-screen lg:overflow-hidden">
      <header className="flex items-center justify-between gap-4 border-b px-4 py-3 lg:px-6">
        <h1 className="text-lg font-semibold">
          <Link href="/" className="hover:underline">Photo Framer</Link>
        </h1>
        <div className="flex items-center gap-4">
          <ThemeSwitch />
          <FeedbackLink />
        </div>
      </header>

      <div className="grid flex-1 content-start gap-6 p-4 lg:min-h-0 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)] lg:p-6">
        {/* Preview and thumbnails: first on a phone, wide left column on a desktop */}
        <main ref={previewColumn} className="flex min-w-0 flex-col gap-4 lg:min-h-0">
          {[error, ...notices].filter(Boolean).map((message, i) => (
            <Alert variant="destructive" key={i} className="shrink-0">
              <AlertDescription role="alert">{message}</AlertDescription>
            </Alert>
          ))}

          {photo ? (
            <>
              <figure className="relative flex items-center justify-center rounded-xl bg-muted p-4 lg:min-h-0 lg:flex-1 lg:p-8 lg:[container-type:size]">
                {previewUrl && previewPlan ? (
                  <TextBlockOverlay plan={previewPlan} onMove={(id, move) => (id === PALETTE_ID ? updatePalette(move) : updateBlock(id, move))}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL; next/image adds nothing here */}
                    <img
                      src={previewUrl}
                      alt="Preview of the Framed Photo"
                      className="h-auto max-h-[75vh] w-auto max-w-full object-contain shadow-lg lg:max-h-[calc(100cqh-4rem)] lg:max-w-[calc(100cqw-4rem)]"
                    />
                  </TextBlockOverlay>
                ) : (
                  <div className="aspect-square w-full max-w-md" />
                )}
                {isUpdatingPreview && (
                  <Spinner className="absolute top-3 right-3 size-5 text-muted-foreground" aria-label="Updating the Preview" />
                )}
              </figure>

              {/* Rotation of the Selected Photo only */}
              <div className="flex shrink-0 justify-center gap-2">
                <Button variant="outline" size="icon" onClick={() => rotateSelected(-90)} aria-label="Rotate left">
                  <RotateCcw aria-hidden />
                </Button>
                <Button variant="outline" size="icon" onClick={() => rotateSelected(90)} aria-label="Rotate right">
                  <RotateCw aria-hidden />
                </Button>
              </div>

              {/* Thumbnail row: every Photo in the Batch; a click selects it */}
              <section aria-label="Photos" className="flex shrink-0 gap-3 overflow-x-auto pt-2 pb-1">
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
        <aside className="flex flex-col gap-6 rounded-xl border bg-card p-4 text-card-foreground lg:overflow-y-auto lg:[scrollbar-width:none]">
          <LayoutSwitch layout={settings.layout} onLayoutChange={changeLayout} />
          <TextBlockSection
            blocks={settings.textBlocks}
            onBlockChange={updateBlock}
            onAdd={() => setSettings((s) => ({ ...s, textBlocks: addTextBlock(s.textBlocks) }))}
            onDelete={(id) => {
              setSettings((s) => ({ ...s, textBlocks: s.textBlocks.filter((b) => b.id !== id) }));
              setBatch((b) => dropTextEdits(b, id));
            }}
            edits={selected?.textEdits ?? null}
            onEdit={(blockId, text) => selectedId && setBatch((b) => setTextEdit(b, selectedId, blockId, text))}
            onResetEdit={(blockId) => selectedId && setBatch((b) => resetTextEdit(b, selectedId, blockId))}
          />
          <PaletteSection
            shown={settings.palette !== null}
            onShownChange={(shown) => setSettings((s) => ({ ...s, palette: shown ? addPalette() : null }))}
          />
          <Separator />
          <FrameSection settings={settings} onSettingsChange={updateSettings} />
          <Separator />
          <AspectRatioSection
            aspectRatio={settings.aspectRatio}
            onAspectRatioChange={(aspectRatio) => updateSettings({ aspectRatio })}
            customRatio={customRatio}
            onCustomRatioChange={setCustomRatio}
          />
          <Separator />
          <OutputSection
            downloadWidth={downloadWidth}
            onDownloadWidthChange={(width) => {
              setDownloadWidth(width);
              setSizeNotice(null);
            }}
            sizeNotice={sizeNotice}
            photoCount={batch.length}
            canDownload={previewUrl !== null}
            zipProgress={zipProgress}
            onDownload={handleDownload}
            onZipDownload={handleZipDownload}
            onCancelZip={() => (cancelZip.current = true)}
          />
          <Separator />
          <Button variant="outline" onClick={resetSettings}>
            Reset settings
          </Button>
        </aside>
      </div>

      <AlertDialog open={pendingLayout !== null} onOpenChange={(open) => !open && setPendingLayout(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Replace your arrangement?</AlertDialogTitle>
            <AlertDialogDescription>
              Picking another Layout replaces the Frame sides and all the Text Blocks. Your changes to them are lost.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => pendingLayout && applyLayout(pendingLayout)}>Replace</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <footer className="px-4 pb-4 text-xs text-muted-foreground lg:px-6">
        Location names from{" "}
        <a href="https://www.geonames.org" className="underline underline-offset-2">
          GeoNames
        </a>
        , under{" "}
        <a href="https://creativecommons.org/licenses/by/4.0/" className="underline underline-offset-2">
          CC BY 4.0
        </a>
        .
      </footer>
    </div>
  );
}
