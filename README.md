# Photo Framer

Photo Framer puts your photos inside a frame and writes text from their EXIF data on it: the camera, the exposure, the place and the date.

**Try it: [photo-framer-xi.vercel.app](https://photo-framer-xi.vercel.app)**. Free, with no sign-up and nothing to install.

![A beach photo in a white frame, with "Shot on FUJIFILM X-M5" and "45 mm f/5.6 1/4000s ISO1250" below it](docs/images/sample.jpg)

Everything happens in your browser: your photos are never uploaded, and the output keeps no EXIF data. The place shows only if you put it in the text.

## Features

- **Five layouts**: Classic, Postcard, Instant, Gallery and Spine. Each one is a starting point that you can change.
- **Text you can move**: drag a text block in the preview, or set its side, font, size, colour, alignment and rotation. Some fonts can also draw Japanese characters.
- **Fields from the photo**: camera, lens settings, location, date and, on some cameras, the shutter count.
- **Location without a server**: the city and country come from the photo's GPS data and a city list, on your device.
- **Palette**: the three main colours of the photo, as swatches on the frame.
- **Any frame**: white, black or any other colour, with a separate size for each side.
- **Batches**: frame up to 20 photos with one set of settings and download them in one ZIP.
- **Output**: a JPEG 1080, 2048 or 4096 px wide, or at the photo's full size.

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
| `npm test`      | Run the unit tests (Vitest)      |

No environment variables are needed.

The Postcard Location uses a city list, `public/cities.tsv`, built from [GeoNames](https://www.geonames.org) (CC BY 4.0). To build it again, run `node scripts/build-cities.mjs`.

## How to use

1. Drop your photos on the page, or click the drop area to choose them.
2. Pick a layout.
3. Change the text blocks, the palette and the frame. Your text for one photo can differ from the rest of the batch.
4. Under **Aspect Ratio**, pick a preset, type your own ratio, or keep the original. The photo is cropped to fit.
5. Under **Output**, pick a width, then download one photo or the whole batch as a ZIP. A file is named after its photo, for example `DSCF0412-framed.jpg`.

The preview is the same image as the download, rendered at the size of your screen. The page follows your system's dark mode setting; the **Dark mode** switch overrides it. A photo with no EXIF data still gets a frame; text with no data is left out.

The browser saves your last arrangement (layout, frame, text blocks and palette) and restores it on the next visit. **Reset settings** clears it. Photos, EXIF data and per-photo text are not saved.

## How it works

Everything runs in the browser ([ADR 0001](docs/adr/0001-render-in-the-browser.md)). There is no server API.

```
Main thread (app/frame/page.tsx)        Web Worker (lib/render-worker.ts)
────────────────────────────────        ─────────────────────────────────
reads EXIF with ExifReader
  ── Photo + EXIF + settings ────────▶  decodes the Photo upright (EXIF orientation)
                                        planFrame() → sizes, crop, caption lines
                                        draws on an OffscreenCanvas
  ◀───────────── JPEG blob ──────────   exports JPEG quality 92, no EXIF
shows it as the preview / download
```

- `planFrame()` in `lib/frame-plan.ts` holds every frame and caption rule as a pure function, with unit tests. The worker only draws the plan.
- Sizes are fractions of the output width, so the frame looks the same at every output size. The sliders show these fractions as percents.
- Decoding and drawing happen in the worker, so the page stays responsive with large photos.

## Project layout

```
app/
  page.tsx                     Landing page
  frame/page.tsx               The editor: Photos, EXIF, settings, Preview, download
  layout.tsx                   Root layout, fonts and theme provider
components/photo-drop-zone.tsx Drop area / file chooser for Photos
components/settings/           Sections of the settings panel
components/size-slider.tsx     Slider for a size, shown in percent
components/theme-switch.tsx    Dark mode switch
components/ui/                 shadcn/ui components (generated, do not edit by hand)
lib/frame-plan.ts              planFrame(): frame and caption rules (pure, tested)
lib/saved-arrangement.ts       Saves and restores the last Arrangement in the browser (tested)
lib/shutter-count.ts           Reads the Shutter Count from the maker's own data (pure, tested)
lib/download-name.ts           framedFileName(): download file names (pure, tested)
lib/render-worker.ts           Web Worker that decodes and draws a Frame Plan
lib/renderer.ts                Main-thread client for the worker
lib/utils.ts                   cn() class name helper
hooks/use-mobile.ts            useIsMobile() hook
docs/adr/                      Architecture decision records
docs/agents/                   Notes for coding agents
docs/images/                   Images for this README
```

## Tech stack

- [Next.js](https://nextjs.org) 16 (App Router), React 19, TypeScript
- [Tailwind CSS](https://tailwindcss.com) 4 and [shadcn/ui](https://ui.shadcn.com)
- [ExifReader](https://github.com/mattiasw/ExifReader) for EXIF in the browser
- Canvas (`OffscreenCanvas` in a Web Worker) for rendering
- [Vitest](https://vitest.dev) for unit tests

## Contributing

Issues are on GitHub: [Wijaya-Putra/photo-framer](https://github.com/Wijaya-Putra/photo-framer/issues).

For coding agents: read `AGENTS.md` first. This Next.js version has breaking changes.

## License

[MIT](LICENSE)
