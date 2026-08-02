'use client'

import { useState, ChangeEvent } from "react";
import { useRef } from "react";
import ExifReader from 'exifreader';
import { Input } from "@/components/ui/input";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { AspectRatio } from "@/components/ui/aspect-ratio";
import Image from "next/image";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { toPng } from 'html-to-image';
import { Button } from "@/components/ui/button";

interface ExifDataEntry {
  description: string;
  [key: string]: any;
}

interface ExifMetaData {
  [key: string]: ExifDataEntry;
}

export default function Home() {
  const [pictureURL, setPreviewUrl] = useState<string | null>(null);
  const [metaData, setExifData] = useState<ExifMetaData | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);

  const [visibleTags, setVisibleTags] = useState([
    'Make',
    'Model',
    'ExposureTime',
    'ISOSpeedRatings',
    'ShutterSpeedValue',
    'ApertureValue',
  ]);

  const allowedTags = [
    'Make',
    'Model',
    'DateTime',
    'ExposureTime',
    'FNumber',
    'ISOSpeedRatings',
    'DateTimeOriginal',
    'DateTimeDigitized',
    'ShutterSpeedValue',
    'ApertureValue',
    'BrightnessValue',
    'ExposureBiasValue',
    'MaxApertureValue',
    'FocalLength',
    'FocalLengthIn35mmFilm'
];
  
  const allValidTags = metaData ? Object.keys(metaData).filter(key => allowedTags.includes(key)) : [];
  const isAllTagsVisible = visibleTags.length === allValidTags.length;

  const toggleAllTagsVisibility = () => {
    if (isAllTagsVisible) {
      setVisibleTags([]);
    } else {
      setVisibleTags(allValidTags);
    }
  }

  const toggleTagVisibility = (tag: string) => {
    setVisibleTags((prevVisibleTags) => {
      if (prevVisibleTags.includes(tag)) {
        return prevVisibleTags.filter((t) => t !== tag);
      } else {
        return [...prevVisibleTags, tag];
      }
    });
  }

  const handleFileUpload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const picture = event.target.files?.[0];
    if (!picture) return;

    const pictureURL = URL.createObjectURL(picture);
    setPreviewUrl(pictureURL);

    try{
      const metaData: ExifMetaData = await ExifReader.load(picture)

      setExifData(metaData);
      
    } catch (error){
      console.error("No EXIF data found or error reading file:", error);
      setExifData(null);
    }
  }

  const handleDownload = async () => {
    if (frameRef.current === null) return;

    try {
      const dataUrl = await toPng(frameRef.current, {
        quality: 1,
        backgroundColor: '#ffffff',
      });

      const link = document.createElement('a');
      link.download = 'image_with_metadata.png';
      link.href = dataUrl;
      link.click();
    } catch (error) {
      console.error('Error generating image:', error);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-12">

      {/* Image Upload */}
      <div className="flex flex-col w-full gap-4 mb-4 bg-teal-50">
        <Field>
          <FieldLabel>Image</FieldLabel>
          <Input type="file" accept="image/*" onChange={handleFileUpload} placeholder="Upload Image"/>
          <FieldDescription>
          Select a picture to upload.
          </FieldDescription>
        </Field>

        <Button onClick={handleDownload} className="mt-4">
          Download Image
        </Button>
      </div>

      {/* Setting & Preview */}
      <div className="flex flex-row w-full">

        {/* Setting */}
        <div className="bg-red-200 w-1/2 ">
          <h2 className="text-lg font-bold p-4">EXIF Metadata Settings</h2>

          <FieldGroup className="max-w-sm gap-2 p-4">

            <Field orientation="horizontal">
              <Checkbox checked={isAllTagsVisible} onCheckedChange={toggleAllTagsVisibility} />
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
              })
            }
          </FieldGroup>
        </div>
        
        {/* Preview */}
        <div ref={frameRef} className="bg-yellow-50 w-1/2">
          <h2 className="text-lg font-bold p-4">Preview</h2>
          
          <div ref={frameRef} className="bg-slate-50 shadow-lg p-4">

            {/* Picture */}
            {pictureURL && (
              <div>
                <AspectRatio ratio={1/1} className="w-full bg-muted">
                  <Image
                    src={pictureURL}
                    alt="Uploaded"
                    fill
                    className="object-cover"
                  />
                </AspectRatio>
              </div>
            )}

            {/* Tags */}
            {visibleTags.length > 0 && metaData && (
              <div className="flex flex-col items-center justify-center mt-4">

                {/* Make & Model */}
                <p className="text-gray-800 text-lg">
                  Shot on <span className="font-bold">
                    {visibleTags.includes('Make') && metaData['Make'] ? metaData['Make'].description : ''}
                    {" "}
                    {visibleTags.includes('Model') && metaData['Model'] ? ` ${metaData['Model'].description}` : ''}
                  </span>
                </p>

                <p className="text-zinc-900 text-sm mt-1 flex gap-2 flex-wrap justify-center">
                  {allValidTags.map((key) => {
                    if (key === 'Make' || key === 'Model') return null;
                    const value = metaData[key];
                    if (visibleTags.includes(key)) {
                      return (
                        <span key={key}>
                          {value.description}
                        </span>
                      );
                    }
                    return null;
                  })}
                </p>
              </div>
            )}
            
          </div>
        </div>
      </div>
    </div>
  );
}
