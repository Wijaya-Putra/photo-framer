"use client";

// UI
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

// Other Imports
import { useState, ChangeEvent, useEffect, useRef } from "react";
import ExifReader from "exifreader";
import {
  BASE_WIDTH,
  CAPTION_TAGS,
  DEFAULT_SETTINGS,
  type CaptionTag,
  type Exif,
  type FrameSettings,
} from "@/lib/frame-plan";
import { createRenderer, type Renderer } from "@/lib/renderer";
import { framedFileName } from "@/lib/download-name";

const DOWNLOAD_WIDTH = 1080;
// shortcut: fixed Preview width instead of measuring the screen; fine until the new layout (#3).
const PREVIEW_WIDTH = 720;

/** A size field in px at the 1080 px base, as a fraction of the output width. Empty or invalid uses the default. */
function toFraction(px: string, fallback: number): number {
  return /^\d+$/.test(px) ? Number(px) / BASE_WIDTH : fallback;
}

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

export default function Home() {
  const [photo, setPhoto] = useState<File | null>(null);
  const [exif, setExif] = useState<Exif>({});

  // Preview
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rendererRef = useRef<Renderer | null>(null);
  const latestRequest = useRef(0);

  // Customization (px at the 1080 px base)
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [framePadding, setFramePadding] = useState("26");
  const [fontSizeTitle, setFontSizeTitle] = useState("26");
  const [fontSizeSetting, setFontSizeSetting] = useState("16");
  const [textGap, setTextGap] = useState("52");
  const [textLineHeight, setTextLineHeight] = useState("28");
  const [bottomPadding, setBottomPadding] = useState("28");
  const [visibleTags, setVisibleTags] = useState<CaptionTag[]>([...CAPTION_TAGS]);

  const allValidTags = CAPTION_TAGS.filter((tag) => exif[tag]);
  const isAllTagsVisible =
    allValidTags.length > 0 && allValidTags.every((tag) => visibleTags.includes(tag));

  const settings: FrameSettings = {
    aspectRatio,
    visibleTags,
    frameWidth: toFraction(framePadding, DEFAULT_SETTINGS.frameWidth),
    bottomPadding: toFraction(bottomPadding, DEFAULT_SETTINGS.bottomPadding),
    cameraFontSize: toFraction(fontSizeTitle, DEFAULT_SETTINGS.cameraFontSize),
    exposureFontSize: toFraction(fontSizeSetting, DEFAULT_SETTINGS.exposureFontSize),
    textGap: toFraction(textGap, DEFAULT_SETTINGS.textGap),
    lineGap: toFraction(textLineHeight, DEFAULT_SETTINGS.lineGap),
  };
  const settingsKey = JSON.stringify(settings);

  useEffect(() => {
    rendererRef.current = createRenderer();
    return () => rendererRef.current?.terminate();
  }, []);

  // Select All
  const toggleAllTagsVisibility = () => {
    setVisibleTags(isAllTagsVisible ? [] : allValidTags);
  };

  // Toggle Tags
  const toggleTagVisibility = (tag: CaptionTag) => {
    setVisibleTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0];
    if (!picked) return;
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
      .render({ file: photo, exif, settings, outputWidth: PREVIEW_WIDTH })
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
    // settingsKey stands for every value inside settings.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo, exif, settingsKey]);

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
    <div className="flex min-h-screen flex-col items-center p-8">
      <div className="flex flex-row w-full">
        {/* Left Column : Settings & Upload */}
        <div className="bg-red-200 w-1/2 p-4 flex flex-col gap-4">
          {/* Image Upload */}
          <Card className="w-full ">
            <CardHeader>
              <CardTitle>Photo Framer</CardTitle>
              <CardDescription>
                Upload a picture to view its EXIF metadata and download it with
                the selected metadata.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Field>
                <FieldLabel>Image</FieldLabel>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  placeholder="Upload Image"
                />
                <FieldDescription>Select a picture to upload.</FieldDescription>
              </Field>
            </CardContent>
            <CardFooter>
              <Button
                onClick={handleDownload}
                className="w-full"
                disabled={!previewUrl}
              >
                Download Image
              </Button>
            </CardFooter>
          </Card>

          {/* EXIF Metadata */}
          <Card className="w-full ">
            <CardHeader>
              <CardTitle>EXIF Metadata</CardTitle>
              <CardDescription>
                Select which EXIF metadata tags to display on the image.
              </CardDescription>
            </CardHeader>

            <CardContent>
              <FieldGroup className=" w-full gap-2 p-4">
                <Field orientation="horizontal">
                  <Checkbox
                    checked={isAllTagsVisible}
                    onCheckedChange={toggleAllTagsVisibility}
                  />
                  <Label>All</Label>
                </Field>

                {allValidTags.map((key) => {
                  return (
                    <Field orientation="horizontal" key={key}>
                      <Checkbox
                        checked={visibleTags.includes(key)}
                        onCheckedChange={() => toggleTagVisibility(key)}
                      />
                      <Label>{key}</Label>
                    </Field>
                  );
                })}
              </FieldGroup>
            </CardContent>
          </Card>

          {/* Frame Setting */}
          <Card className="w-full">
            <CardHeader>
              <CardTitle>Frame Setting</CardTitle>
              <CardDescription>Configure frame setup</CardDescription>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              <Field>
                <FieldLabel>Aspect Ratio</FieldLabel>
                <Select
                  value={aspectRatio}
                  onValueChange={(val) => {
                    if (val) setAspectRatio(val);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select padding" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1:1">Square (1:1)</SelectItem>
                    <SelectItem value="4:5">Portrait (4:5)</SelectItem>
                    <SelectItem value="9:16">Story (9:16)</SelectItem>
                    <SelectItem value="3:2">Landscape (3:2)</SelectItem>
                    <SelectItem value="16:9">Widescreen (16:9)</SelectItem>
                  </SelectContent>
                </Select>
              </Field>

              <div className="flex grid-cols-2 gap-4">
                <Field>
                  <FieldLabel>Top/Left/Right Padding</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={framePadding}
                    onChange={(e) => setFramePadding(e.target.value)}
                    placeholder="Enter Padding . . ."
                  />
                </Field>

                <Field>
                  <FieldLabel>Bottom Padding</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={bottomPadding}
                    onChange={(e) => setBottomPadding(e.target.value)}
                    placeholder="Enter Bottom Padding . . ."
                  />
                </Field>
              </div>

              <div className="flex grid-cols-2 gap-4">
                <Field>
                  <FieldLabel>Font Size Title</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={fontSizeTitle}
                    onChange={(e) => setFontSizeTitle(e.target.value)}
                    placeholder="Enter Font Size Title . . ."
                  />
                </Field>

                <Field>
                  <FieldLabel>Font Size Setting</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={fontSizeSetting}
                    onChange={(e) => setFontSizeSetting(e.target.value)}
                    placeholder="Enter Font Size Setting . . ."
                  />
                </Field>
              </div>

              <div className="flex grid-cols-2 gap-4">
                <Field>
                  <FieldLabel>Space Below Photo</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={textGap}
                    onChange={(e) => setTextGap(e.target.value)}
                    placeholder="Enter Gap from Text to Image . . ."
                  />
                </Field>

                <Field>
                  <FieldLabel>Space Between Text Lines</FieldLabel>
                  <Input
                    type="number"
                    min={0}
                    value={textLineHeight}
                    onChange={(e) => setTextLineHeight(e.target.value)}
                    placeholder="Enter Text Line Height . . ."
                  />
                </Field>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column : Preview */}
        <div className="bg-yellow-50 w-1/2 p-4 flex flex-col gap-4">
          {/* Header */}
          <h2 className="text-lg font-bold">Preview</h2>

          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}

          {/* Frame */}
          <div className="relative bg-slate-50 shadow-lg p-4">
            {isUpdatingPreview && (
              <div className="absolute inset-0 bg-white/50 flex items-center justify-center font-bold text-zinc-500">
                Updating . . .
              </div>
            )}

            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob URL; next/image adds nothing here
              <img
                src={previewUrl}
                alt="Preview of the Framed Photo"
                className="w-full h-auto object-contain border border-zinc-200 shadow-sm"
              />
            ) : (
              <p className="text-zinc-400">
                Upload an image to see the preview.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
