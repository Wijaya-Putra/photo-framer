# Photo Framer

Photo Framer puts a photo inside a white frame and writes the camera details under it, read from the photo's EXIF data:

![A beach photo in a white frame, with "Shot on FUJIFILM X-M5" and "45 mm f/5.6 1/4000s ISO1250" below it](docs/images/sample.jpg)

The output is a 1080 px wide JPEG, sized for Instagram. The output keeps no EXIF data, so no GPS location leaks.

## Quick start

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open http://localhost:3000.

| Script          | What it does                     |
| --------------- | -------------------------------- |
| `npm run dev`   | Start the dev server             |
| `npm run build` | Build for production             |
| `npm run start` | Run the production build         |
| `npm run lint`  | Run ESLint                       |

No environment variables are needed.

## How to use

1. Upload a photo.
2. Pick the EXIF tags to show (Make, Model, Focal Length, Aperture, Shutter Speed, ISO).
3. Pick an aspect ratio: 1:1, 4:5, 9:16, 3:2 or 16:9. The photo is center-cropped to fit.
4. Change padding, font sizes and spacing if you want.
5. Click **Download Image** to save `framed-image.jpg`.

The preview on the right is the real image the server makes. It updates 500 ms after your last change.

## How it works

```
Browser (app/page.tsx)                         Server (app/api/generate-frame/route.ts)
──────────────────────                         ────────────────────────────────────────
reads EXIF with exifreader
builds the two text lines
  ── POST multipart/form-data ──────────────▶  resizes + crops the photo with sharp
                                               draws the text as SVG
  ◀───────────────── image/jpeg ────────────   puts both on a white canvas
shows it as the preview / download
```

- EXIF is read in the browser. The server never reads EXIF. It only draws the text it gets.
- All rendering happens on the server, so the preview and the download are the same image.

## API

### `POST /api/generate-frame`

The body is `multipart/form-data`.

| Field            | Required | Default | Meaning                                       |
| ---------------- | -------- | ------- | --------------------------------------------- |
| `image`          | yes      | —       | The photo file                                |
| `makeModelText`  | yes      | —       | Line 1, shown as "Shot on **<text>**"         |
| `settingsText`   | yes      | —       | Line 2, for example `45 mm  f/5.6  1/4000s  ISO1250` |
| `aspectRatio`    | no       | `1:1`   | `W:H` of the photo area                       |
| `padding`        | no       | `18`    | Top, left and right frame width, in px        |
| `bottomPadding`  | no       | `28`    | Space below the last text line, in px         |
| `fontSizeTitle`  | no       | `26`    | Font size of line 1, in px                    |
| `fontSizeSetting`| no       | `16`    | Font size of line 2, in px                    |
| `textGap`        | no       | `52`    | Distance from the photo to line 1, in px      |
| `textLineHeight` | no       | `28`    | Distance from line 1 to line 2, in px         |

The number fields must be whole numbers of 0 or more. An empty number field uses the default. `padding` must leave room for the photo: `padding * 2` must be less than 1080.

Note: the UI sends `padding=26` by default, not the API default of `18`.

Responses:

- `200`: the framed JPEG (quality 100), with `Content-Type: image/jpeg`.
- `400`: the input is not correct. The body names the field, for example:
  - `{ "error": "Missing field: settingsText" }`
  - `{ "error": "Invalid field: padding must be a whole number of 0 or more" }`
  - `{ "error": "Invalid field: padding leaves no room for the photo" }`
- `500`: `{ "error": "Error processing image" }`. sharp failed. The server log has the cause.

Example:

```bash
curl -X POST http://localhost:3000/api/generate-frame \
  -F image=@photo.jpg \
  --form-string makeModelText="FUJIFILM X-M5" \
  --form-string settingsText="45 mm  f/5.6  1/4000s  ISO1250" \
  -F aspectRatio=3:2 \
  -o framed.jpg
```

## Project layout

```
app/
  page.tsx                     The whole UI: upload, EXIF, settings, preview
  layout.tsx                   Root layout and fonts
  api/generate-frame/route.ts  Image rendering endpoint
components/ui/                 shadcn/ui components (generated, do not edit by hand)
lib/utils.ts                   cn() class name helper
hooks/use-mobile.ts            useIsMobile() hook
docs/agents/                   Notes for coding agents
docs/images/                   Images for this README
```

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript
- [Tailwind CSS](https://tailwindcss.com) 4 and [shadcn/ui](https://ui.shadcn.com)
- [sharp](https://sharp.pixelplumbing.com) for image work on the server
- [ExifReader](https://github.com/mattiasw/ExifReader) for EXIF in the browser

## Contributing

Issues are on GitHub: [Wijaya-Putra/photo-framer](https://github.com/Wijaya-Putra/photo-framer/issues).

For coding agents: read `AGENTS.md` first. This Next.js version has breaking changes.

## License

[MIT](LICENSE)
