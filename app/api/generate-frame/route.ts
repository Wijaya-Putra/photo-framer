import sharp from "sharp";
import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    // Data the API receives
    const formData = await req.formData();
    const file = formData.get("image") as File | null;
    const makeModelText = formData.get("makeModelText") as string | null;
    const settingsText = formData.get("settingsText") as string | null;

    if (!file || !makeModelText || !settingsText) {
      const missing = !file
        ? "image"
        : !makeModelText
          ? "makeModelText"
          : "settingsText";
      return NextResponse.json(
        { error: `Missing field: ${missing}` },
        { status: 400 },
      );
    }

    // Customization: empty or absent fields use the default
    const defaults = {
      padding: 18,
      fontSizeTitle: 26,
      fontSizeSetting: 16,
      textGap: 52,
      textLineHeight: 28,
      bottomPadding: 28,
    };
    const numbers = { ...defaults };
    for (const name of Object.keys(defaults) as (keyof typeof defaults)[]) {
      const raw = formData.get(name);
      if (raw === null || raw === "") continue;
      if (typeof raw !== "string" || !/^\d+$/.test(raw)) {
        return NextResponse.json(
          { error: `Invalid field: ${name} must be a whole number of 0 or more` },
          { status: 400 },
        );
      }
      numbers[name] = Number(raw);
    }
    const {
      padding,
      fontSizeTitle,
      fontSizeSetting,
      textGap: textGapToImage,
      textLineHeight,
      bottomPadding,
    } = numbers;
    const aspectRatio = (formData.get("aspectRatio") as string) || "1:1";

    const imageBuffer = Buffer.from(await file.arrayBuffer());

    // Image Setup
    const targetWidth = 1080;
    const imageWidth = targetWidth - padding * 2;
    if (imageWidth <= 0) {
      return NextResponse.json(
        { error: "Invalid field: padding leaves no room for the photo" },
        { status: 400 },
      );
    }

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
        "Content-Type": "image/jpeg",
        "Content-Disposition": 'attachment; filename="framed-image.jpg"',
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
