import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    // Data the API receives
    const formData = await req.formData();
    const file = formData.get("image") as File | null;
    const makeModelText = formData.get("makeModelText") as string | null;
    const settingsText = formData.get("settingsText") as string | null;

    // Customization
    const padding = parseInt((formData.get("padding") as string) || "18");
    const fontSizeTitle = parseInt(
      (formData.get("fontSizeTitle") as string) || "26",
    );
    const fontSizeSetting = parseInt(
      (formData.get("fontSizeSetting") as string) || "16",
    );
    const textGapToImage = parseInt(
      (formData.get("textGap") as string) || "52",
    );
    const textLineHeight = parseInt(
      (formData.get("textLineHeight") as string) || "28",
    );
    const bottomPadding = parseInt(
      (formData.get("bottomPadding") as string) || "28",
    );
    const aspectRatio = (formData.get("aspectRatio") as string) || "1:1";

    if (!file || !makeModelText || !settingsText) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }

    const imageBuffer = Buffer.from(await file.arrayBuffer());

    // Image Setup
    const targetWidth = 1080;
    const imageWidth = targetWidth - padding * 2;

    // Calculate aspect ratio of image
    let imageHeight = imageWidth;
    const [ratioW, ratioH] = aspectRatio.split(":").map(Number);
    if (ratioW && ratioH) {
      imageHeight = Math.round(imageWidth * (ratioH / ratioW));
    }

    // Image's Size
    const resizeImage = await sharp(imageBuffer)
      .resize({
        width: imageWidth,
        height: imageHeight,
        fit: "cover",
      })
      .toBuffer();

    const targetHeight =
      padding + imageHeight + textGapToImage + textLineHeight + bottomPadding;

    // Sanitize
    const escapeXML = (unsafeString: string) => {
      if (!unsafeString) return "";
      return unsafeString
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    };

    // Text on the image
    const svgText = `
      <svg xmlns="http://www.w3.org/2000/svg" width="${targetWidth}" height="${targetHeight}">
        <text x="50%" y="${padding + imageHeight + textGapToImage}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSizeTitle}" fill="#1f2937">
          Shot on <tspan font-weight="bold">${escapeXML(makeModelText)}</tspan>
        </text>
        <text x="50%" y="${padding + imageHeight + textGapToImage + textLineHeight}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${fontSizeSetting}" fill="#3f3f46">
          <tspan xml:space="preserve">${escapeXML(settingsText)}</tspan>
        </text>
      </svg>
    `.trim();

    // Final Image for API
    const finalImage = await sharp({
      create: {
        width: targetWidth,
        height: targetHeight,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([
        { input: Buffer.from(svgText), top: 0, left: 0 },
        { input: resizeImage, top: padding, left: padding },
      ])
      .jpeg({ quality: 100 })
      .toBuffer();

    return new NextResponse(finalImage, {
      status: 200,
      headers: {
        contentType: "image/jpeg",
        contentDisposition: 'attachment; filename="framed-image.jpg"',
      },
    });
  } catch (error) {
    console.error("Error processing image:", error);
    return NextResponse.json(
      { error: "Error processing image" },
      { status: 500 },
    );
  }
}
