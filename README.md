# Photo Framer

Photo Framer puts a photo inside a white frame and writes the camera details under it, read from the photo's EXIF data:

![A beach photo in a white frame, with "Shot on FUJIFILM X-M5" and "45 mm f/5.6 1/4000s ISO1250" below it](docs/images/sample.jpg)

The output is a 1080 px wide JPEG. Everything happens in your browser: the photo is never uploaded, and the output keeps no EXIF data, so no GPS location leaks.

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

1. Drop a photo on the page, or click the drop area to choose one.
2. Under **Caption**, pick the EXIF tags to show (Make, Model, focal length, aperture, shutter speed, ISO).
3. Under **Aspect Ratio**, pick 1:1, 4:5, 9:16, 3:2 or 16:9. The photo is center-cropped to fit.
4. Move the sliders to change the frame width, caption sizes and spacing. Each value is a percent of the framed photo's width.
5. Under **Output**, click **Download**. The file is named after your photo, for example `DSCF0412-framed.jpg`.

The preview is the same image as the download, rendered at the size of your screen. The page follows your system's dark mode setting; the **Dark mode** switch overrides it. A photo with no EXIF data still gets a frame; any caption line with no data is left out.

The browser saves your last Arrangement (Layout, Frame, Text Blocks and Palette) and restores it on the next visit. **Reset settings** clears it. Photos, EXIF data and per-photo text are not saved.

## How it works

Everything runs in the browser ([ADR 0001](docs/adr/0001-render-in-the-browser.md)). There is no server API.

```
Main thread (app/page.tsx)              Web Worker (lib/render-worker.ts)
──────────────────────────              ─────────────────────────────────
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
  page.tsx                     Page state and layout: Photo, EXIF, settings, Preview, download
  layout.tsx                   Root layout, fonts and theme provider
components/photo-drop-zone.tsx Drop area / file chooser for Photos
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
