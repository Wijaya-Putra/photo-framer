"use client";

// UI
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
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
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";

// Other Imports
import { useState, ChangeEvent, useEffect } from "react";
import ExifReader from "exifreader";

interface ExifDataEntry {
  description: string;
  [key: string]: any;
}

interface ExifMetaData {
  [key: string]: ExifDataEntry;
}

// Format Metadata
function getFormattedTag(key: string, description: string): string {
  if (!description) return "";

  switch (key) {
    case "DateTimeOriginal":
    case "DateTime":
    case "DateTimeDigitized":
      const [datePart, timePart] = description.split(" ");
      if (datePart && timePart) {
        const StandardDate = `${datePart.replace(/:/g, "-")} ${timePart}`;
        const dateObj = new Date(StandardDate);
        if (!isNaN(dateObj.getTime())) {
          return new Intl.DateTimeFormat("en-US", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
          }).format(dateObj);
        }
      }
      return description;

    case "ExposureTime":
      return `${description}s`;

    case "ISOSpeedRatings":
      return `ISO${description}`;

    case "ShutterSpeedValue":
      return `${description}`;

    case "ApertureValue":
      return `f/${description}`;

    case "FocalLength":
      return `${description}`;

    default:
      return description;
  }
}

export default function Home() {
  const [pictureURL, setPreviewUrl] = useState<string | null>(null);
  const [metaData, setExifData] = useState<ExifMetaData | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  // Real Time Pic
  const [previewBlobUrl, setPreviewBlobUrl] = useState<string | null>(null);
  const [isUpdatingPreview, setIsUpdatingPreview] = useState(false);

  // Customization
  const [aspectRatio, setAspectRatio] = useState("1:1");
  const [framePadding, setFramePadding] = useState("26");
  const [fontSizeTitle, setFontSizeTitle] = useState("26");
  const [fontSizeSetting, setFontSizeSetting] = useState("16");
  const [textGap, setTextGap] = useState("52");
  const [textLineHeight, setTextLineHeight] = useState("28");
  const [bottomPadding, setBottomPadding] = useState("28");

  // Tags that are enabled when image is uploaded
  const [visibleTags, setVisibleTags] = useState([
    "Make",
    "Model",
    "FocalLength",
    "FNumber",
    "ExposureTime",
    "ISOSpeedRatings",
  ]);

  // List of tags that are shown in the checkboxes
  const allowedTags = [
    "Make", // Camera brand
    "Model", // Camera model
    "FocalLength", // e.g., 50mm
    "FNumber", // e.g., f/1.8 (Aperture)
    "ExposureTime", // e.g., 1/200s (Shutter speed)
    "ISOSpeedRatings", // e.g., ISO 400
  ];

  const allValidTags = metaData
    ? allowedTags.filter((key) => metaData[key])
    : [];
  const isAllTagsVisible = visibleTags.length === allValidTags.length;

  // Select All
  const toggleAllTagsVisibility = () => {
    if (isAllTagsVisible) {
      setVisibleTags([]);
    } else {
      setVisibleTags(allValidTags);
    }
  };

  //Toggle Tags
  const toggleTagVisibility = (tag: string) => {
    setVisibleTags((prevVisibleTags) => {
      if (prevVisibleTags.includes(tag)) {
        return prevVisibleTags.filter((t) => t !== tag);
      } else {
        return [...prevVisibleTags, tag];
      }
    });
  };

  // Upload image to BE
  const handleFileUpload = async (
    event: ChangeEvent<HTMLInputElement>,
  ): Promise<void> => {
    const picture = event.target.files?.[0];
    if (!picture) return;

    setSelectedFile(picture);

    const pictureURL = URL.createObjectURL(picture);
    setPreviewUrl(pictureURL);

    try {
      const metaData: ExifMetaData = await ExifReader.load(picture);

      setExifData(metaData);
    } catch (error) {
      console.error("No EXIF data found or error reading file:", error);
      setExifData(null);
    }
  };

  // Live Preview from BE
  useEffect(() => {
    if (!selectedFile) return;

    const timer = setTimeout(async () => {
      setIsUpdatingPreview(true);

      try {
        const makeTag =
          visibleTags.includes("Make") && metaData && metaData["Make"]
            ? metaData["Make"].description
            : "";
        const modelTag =
          visibleTags.includes("Model") && metaData && metaData["Model"]
            ? metaData["Model"].description
            : "";
        const makeModelText = `${makeTag} ${modelTag}`.trim();

        const settingsText = allValidTags
          .filter(
            (key) =>
              key !== "Make" && key !== "Model" && visibleTags.includes(key),
          )
          .map((key) => {
            if (!metaData || !metaData[key]) return "";
            return getFormattedTag(key, metaData[key].description);
          })
          .filter(Boolean)
          .join("  ");

        // Customization
        const formData = new FormData();
        formData.append("image", selectedFile as Blob);
        formData.append("makeModelText", makeModelText);
        formData.append("settingsText", settingsText);
        formData.append("aspectRatio", aspectRatio);
        formData.append("padding", framePadding);
        formData.append("fontSizeTitle", fontSizeTitle);
        formData.append("fontSizeSetting", fontSizeSetting);
        formData.append("textGap", textGap);
        formData.append("textLineHeight", textLineHeight);
        formData.append("bottomPadding", bottomPadding);

        // calling API
        const response = await fetch("/api/generate-frame", {
          method: "POST",
          body: formData,
        });

        if (response.ok) {
          const blob = await response.blob();

          // Clean up
          if (previewBlobUrl) {
            URL.revokeObjectURL(previewBlobUrl);
          }

          setPreviewBlobUrl(URL.createObjectURL(blob));
        }
      } catch (error) {
        console.error("Error Updating Preview:", error);
      } finally {
        setIsUpdatingPreview(false);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    selectedFile,
    visibleTags,
    aspectRatio,
    framePadding,
    fontSizeTitle,
    fontSizeSetting,
    textGap,
    textLineHeight,
    bottomPadding,
    metaData,
  ]);

  // Download Image
  const handleDownload = async () => {
    if (!previewBlobUrl) return;
    const link = document.createElement("a");
    link.download = "framed-image.jpg";
    link.href = previewBlobUrl;
    link.click();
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
                disabled={!pictureURL}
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

          {/* Frame */}
          <div className="bg-slate-50 shadow-lg p-4">
            {isUpdatingPreview && (
              <div className="fixed inset-0 bg-white/50 flex items-center justify-center z-50 font-bold text-zinc-500">
                Updating . . .
              </div>
            )}

            {previewBlobUrl ? (
              <img
                src={previewBlobUrl}
                alt="True Server Preview"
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
